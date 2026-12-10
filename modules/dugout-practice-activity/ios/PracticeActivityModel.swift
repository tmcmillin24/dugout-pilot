import ActivityKit
import Foundation
import UserNotifications

public struct PracticeActivityAttributes: ActivityAttributes {
  public let sessionID: String

  public struct ContentState: Codable, Hashable {
    public let drill: String
    public let nextDrill: String?
    public let index: Int
    public let count: Int
    public let deadline: Date?
    public let seconds: Int
  }
}

public struct PracticeActivityState: Codable, Sendable {
  public struct Drill: Codable, Sendable {
    public let title: String
    public let seconds: Int
  }

  public let sessionID: String
  public let notificationID: String
  public let drills: [Drill]
  public var phase: Int
  public var deadline: Double?
  public var seconds: Int
  public var updatedAt: Double

  var content: ActivityContent<PracticeActivityAttributes.ContentState> {
    let end = deadline.map { Date(timeIntervalSince1970: $0 / 1000) }
    return ActivityContent(state: .init(
      drill: drills[phase].title, nextDrill: drills.indices.contains(phase + 1) ? drills[phase + 1].title : nil,
      index: phase, count: drills.count, deadline: end, seconds: seconds
    ), staleDate: nil)
  }
}

public actor PracticeActivityStore {
  public static let shared = PracticeActivityStore()
  private let storageKey = "dugout.practice-live-activity.v1"
  private var state: PracticeActivityState? {
    get {
      guard let data = UserDefaults.standard.data(forKey: storageKey) else { return nil }
      return try? JSONDecoder().decode(PracticeActivityState.self, from: data)
    }
    set {
      UserDefaults.standard.set(newValue.flatMap { try? JSONEncoder().encode($0) }, forKey: storageKey)
    }
  }

  public func read(_ sessionID: String) -> String? {
    guard let state, state.sessionID == sessionID,
      let data = try? JSONEncoder().encode(state) else { return nil }
    return String(data: data, encoding: .utf8)
  }

  public func sync(_ json: String) async throws -> Bool {
    guard #available(iOS 17, *), ActivityAuthorizationInfo().areActivitiesEnabled,
      let next = try? JSONDecoder().decode(PracticeActivityState.self, from: Data(json.utf8)),
      next.drills.indices.contains(next.phase) else { return false }
    if let state, state.sessionID == next.sessionID && state.updatedAt > next.updatedAt { return true }
    if let previous = state, previous.sessionID != next.sessionID {
      UNUserNotificationCenter.current().removePendingNotificationRequests(withIdentifiers: [previous.notificationID])
    }
    let activities = Activity<PracticeActivityAttributes>.activities
    for activity in activities where activity.attributes.sessionID != next.sessionID {
      await activity.end(nil, dismissalPolicy: .immediate)
    }
    if let activity = activities.first(where: { $0.attributes.sessionID == next.sessionID }) {
      state = next
      await activity.update(next.content)
    } else {
      let attributes = PracticeActivityAttributes(sessionID: next.sessionID)
      _ = try Activity<PracticeActivityAttributes>.request(
        attributes: attributes, content: next.content, pushType: nil
      )
      state = next
    }
    return true
  }

  public func end(_ sessionID: String?) async {
    if let current = state, sessionID == nil || current.sessionID == sessionID {
      UNUserNotificationCenter.current().removePendingNotificationRequests(withIdentifiers: [current.notificationID])
      state = nil
    }
    for activity in Activity<PracticeActivityAttributes>.activities
    where sessionID == nil || activity.attributes.sessionID == sessionID {
      await activity.end(nil, dismissalPolicy: .immediate)
    }
  }

  public func handle(_ action: String, activityID: String) async {
    guard let activity = Activity<PracticeActivityAttributes>.activities.first(where: { $0.id == activityID }),
      var next = state, next.sessionID == activity.attributes.sessionID else { return }
    let now = Date().timeIntervalSince1970 * 1000
    let command = action == "toggle"
      ? ((next.deadline ?? 0) > now ? "pause" : "start")
      : action
    switch command {
    case "pause":
      guard let deadline = next.deadline, deadline > now else { return }
      next.seconds = max(1, Int(ceil((deadline - now) / 1000)))
      next.deadline = nil
    case "start":
      guard (next.deadline ?? 0) <= now else { return }
      if next.deadline != nil || next.seconds == 0 {
        next.seconds = next.drills[next.phase].seconds
      }
      guard next.seconds > 0 else { return }
      next.deadline = now + Double(next.seconds) * 1000
    case "previous", "next":
      let target = next.phase + (command == "previous" ? -1 : 1)
      guard next.drills.indices.contains(target) else { return }
      next.phase = target
      next.seconds = next.drills[next.phase].seconds
      next.deadline = nil
    default:
      return
    }
    next.updatedAt = max(now, next.updatedAt + 1)
    state = next
    let center = UNUserNotificationCenter.current()
    center.removePendingNotificationRequests(withIdentifiers: [next.notificationID])
    if let deadline = next.deadline {
      let content = UNMutableNotificationContent()
      content.title = "Practice timer finished"
      if let title = next.content.state.nextDrill {
        content.body = "Next: " + title
        content.userInfo = ["nextDrillTitle": title]
      } else {
        content.body = next.content.state.drill + " is complete."
      }
      content.sound = UNNotificationSound(named: UNNotificationSoundName("practice-timer.wav"))
      let trigger = UNTimeIntervalNotificationTrigger(timeInterval: max(1, (deadline - now) / 1000), repeats: false)
      try? await center.add(UNNotificationRequest(identifier: next.notificationID, content: content, trigger: trigger))
    }
    if let latest = state, latest.sessionID == next.sessionID {
      await activity.update(latest.content)
    }
  }
}
