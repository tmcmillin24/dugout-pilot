import AppIntents
#if canImport(DugoutPracticeActivity)
internal import DugoutPracticeActivity
#endif

@available(iOS 17.0, *)
struct PracticeTimerIntent: LiveActivityIntent {
  static let title: LocalizedStringResource = "Control practice timer"
  static let isDiscoverable = false

  @Parameter(title: "Action") var action: String
  @Parameter(title: "Activity") var activityID: String

  init() {}

  init(_ action: String, activityID: String) {
    self.action = action
    self.activityID = activityID
  }

  func perform() async throws -> some IntentResult {
    await PracticeActivityStore.shared.handle(action, activityID: activityID)
    return .result()
  }
}
