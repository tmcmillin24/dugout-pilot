import ActivityKit
import Foundation
import SwiftUI
import WidgetKit

@main
struct PracticeTimerWidget: Widget {
  var body: some WidgetConfiguration {
    ActivityConfiguration(for: PracticeActivityAttributes.self) { context in
      TimelineView(.explicit(transitions(context.state))) { timing in
        lockScreen(context, expired: isExpired(context, at: timing.date))
      }
      .activityBackgroundTint(.white)
      .activitySystemActionForegroundColor(navy)
    } dynamicIsland: { context in
      DynamicIsland {
        DynamicIslandExpandedRegion(.leading) {
          Text("Practice").font(.caption.bold())
        }
        DynamicIslandExpandedRegion(.trailing) {
          TimelineView(.explicit(transitions(context.state))) { timing in
            countdown(context.state, expired: isExpired(context, at: timing.date)).font(.headline)
          }
        }
        DynamicIslandExpandedRegion(.bottom) {
          TimelineView(.explicit(transitions(context.state))) { timing in
            let expired = isExpired(context, at: timing.date)
            VStack(alignment: .leading, spacing: 6) {
              Text(drillTitle(context.state, expired: expired)).lineLimit(1)
              controls(context, expired: expired, tint: .white)
            }
          }
        }
      } compactLeading: {
        Image(systemName: "timer")
      } compactTrailing: {
        TimelineView(.explicit(transitions(context.state))) { timing in
          countdown(context.state, expired: isExpired(context, at: timing.date)).frame(maxWidth: 50)
        }
      } minimal: {
        Image(systemName: "timer")
      }
    }
  }

  private func lockScreen(_ context: ActivityViewContext<PracticeActivityAttributes>, expired: Bool) -> some View {
    VStack(alignment: .leading, spacing: 12) {
      HStack {
        Image("DugoutWordmark")
          .resizable()
          .scaledToFit()
          .frame(width: 126, height: 30)
          .accessibilityLabel("Dugout Pilot")
        Spacer(minLength: 8)
        Text("DRILL \(min(context.state.index + (expired ? 2 : 1), context.state.count)) OF \(context.state.count)")
          .font(.caption2.weight(.semibold))
          .tracking(0.7)
          .foregroundStyle(navy)
      }
      Text(drillTitle(context.state, expired: expired))
        .font(.headline)
        .frame(maxWidth: .infinity, alignment: .leading)
        .fixedSize(horizontal: false, vertical: true)
      HStack(spacing: 12) {
        countdown(context.state, expired: expired)
          .font(.system(size: 24, weight: .bold, design: .rounded))
          .foregroundStyle(.white)
          .frame(width: 94, height: 44, alignment: .center)
          .background(navy, in: RoundedRectangle(cornerRadius: 11))
        Spacer(minLength: 0)
        controls(context, expired: expired, tint: navy)
      }
    }
    .foregroundStyle(navy)
    .padding(14)
  }

  private var navy: Color { Color(red: 0.03, green: 0.18, blue: 0.29) }

  private func transitions(_ state: PracticeActivityAttributes.ContentState) -> [Date] {
    let now = Date.now
    return [now] + (state.deadline.map { $0 > now ? [$0] : [] } ?? [])
  }

  private func isExpired(_ context: ActivityViewContext<PracticeActivityAttributes>, at date: Date) -> Bool {
    context.state.deadline.map { context.isStale || $0 <= date } ?? false
  }

  private func drillTitle(_ state: PracticeActivityAttributes.ContentState, expired: Bool) -> String {
    if expired { return state.nextDrill ?? "Practice complete" }
    return state.deadline == nil && state.seconds == 0 ? "Practice complete" : state.drill
  }

  private func controls(_ context: ActivityViewContext<PracticeActivityAttributes>, expired: Bool, tint: Color) -> some View {
    let running = context.state.deadline != nil && !expired
    return HStack(spacing: 8) {
      action("Previous drill", icon: "backward.end.fill", command: "previous", context: context, tint: tint,
             disabled: expired || context.state.index == 0)
      action(running ? "Pause timer" : expired ? "Start next drill" : "Start or resume timer",
             icon: running ? "pause.fill" : "play.fill",
             command: running ? "pause" : expired ? "start-next" : "start", context: context, tint: tint,
             disabled: expired ? context.state.nextDrill == nil : !running && context.state.seconds == 0)
      action("Next drill", icon: "forward.end.fill", command: "next", context: context, tint: tint,
             disabled: expired || context.state.index + 1 >= context.state.count)
    }
  }

  private func action(_ label: String, icon: String, command: String, context: ActivityViewContext<PracticeActivityAttributes>,
                      tint: Color, disabled: Bool = false) -> some View {
    Button(intent: PracticeTimerIntent(command, activityID: context.activityID)) {
      Image(systemName: icon)
        .font(.system(size: 16, weight: .semibold))
        .frame(width: 44, height: 44)
        .foregroundStyle(tint)
        .background(tint.opacity(0.09), in: RoundedRectangle(cornerRadius: 10))
        .contentShape(Rectangle())
    }
    .buttonStyle(.plain)
    .accessibilityLabel(label)
    .disabled(disabled)
    .opacity(disabled ? 0.3 : 1)
  }

  private func countdown(_ state: PracticeActivityAttributes.ContentState, expired: Bool) -> some View {
    let now = Date.now
    return Group {
      if !expired, let end = state.deadline, end > now {
        Text(timerInterval: now...end, countsDown: true, showsHours: false)
      } else {
        let remaining = expired ? (state.nextSeconds ?? 0) : state.deadline == nil ? state.seconds : 0
        Text(String(format: "%d:%02d", remaining / 60, remaining % 60))
      }
    }
    .lineLimit(1)
    .monospacedDigit()
    .multilineTextAlignment(.center)
  }
}
