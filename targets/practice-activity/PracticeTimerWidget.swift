import ActivityKit
import Foundation
import SwiftUI
import WidgetKit

@main
struct PracticeTimerWidget: Widget {
  var body: some WidgetConfiguration {
    ActivityConfiguration(for: PracticeActivityAttributes.self) { context in
      VStack(alignment: .leading, spacing: 12) {
        HStack {
          Image("DugoutWordmark")
            .resizable()
            .scaledToFit()
            .frame(width: 126, height: 30)
            .accessibilityLabel("Dugout Pilot")
          Spacer(minLength: 8)
          Text("DRILL \(context.state.index + 1) OF \(context.state.count)")
            .font(.caption2.weight(.semibold))
            .tracking(0.7)
            .foregroundStyle(navy)
        }
        Text(context.state.drill)
          .font(.headline)
          .frame(maxWidth: .infinity, alignment: .leading)
          .fixedSize(horizontal: false, vertical: true)
        HStack(spacing: 12) {
          countdown(context.state)
            .font(.system(size: 24, weight: .bold, design: .rounded))
            .foregroundStyle(.white)
            .frame(width: 94, height: 44, alignment: .center)
            .background(navy, in: RoundedRectangle(cornerRadius: 11))
          Spacer(minLength: 0)
          controls(context, tint: navy)
        }
      }
      .foregroundStyle(navy)
      .padding(14)
      .activityBackgroundTint(.white)
      .activitySystemActionForegroundColor(navy)
    } dynamicIsland: { context in
      DynamicIsland {
        DynamicIslandExpandedRegion(.leading) {
          Text("Practice").font(.caption.bold())
        }
        DynamicIslandExpandedRegion(.trailing) {
          countdown(context.state).font(.headline)
        }
        DynamicIslandExpandedRegion(.bottom) {
          VStack(alignment: .leading, spacing: 6) {
            Text(context.state.drill).lineLimit(1)
            controls(context, tint: .white)
          }
        }
      } compactLeading: {
        Image(systemName: "timer")
      } compactTrailing: {
        countdown(context.state).frame(maxWidth: 50)
      } minimal: {
        Image(systemName: "timer")
      }
    }
  }

  private var navy: Color { Color(red: 0.03, green: 0.18, blue: 0.29) }

  private func controls(_ context: ActivityViewContext<PracticeActivityAttributes>, tint: Color) -> some View {
    HStack(spacing: 8) {
      action("Previous drill", icon: "backward.end.fill", command: "previous", context: context, tint: tint, disabled: context.state.index == 0)
      let now = Date.now
      let transitions = [now] + (context.state.deadline.map { $0 > now ? [$0] : [] } ?? [])
      TimelineView(.explicit(transitions)) { timing in
        let running = context.state.deadline.map { $0 > timing.date } ?? false
        action(running ? "Pause timer" : context.state.deadline == nil ? "Start or resume timer" : "Restart timer",
               icon: running ? "pause.fill" : "play.fill", command: "toggle", context: context, tint: tint)
      }
      .frame(width: 44, height: 44)
      action("Next drill", icon: "forward.end.fill", command: "next", context: context, tint: tint,
             disabled: context.state.index + 1 >= context.state.count)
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

  private func countdown(_ state: PracticeActivityAttributes.ContentState) -> some View {
    let now = Date.now
    return Group {
      if let end = state.deadline, end > now {
        Text(timerInterval: now...end, countsDown: true, showsHours: false)
      } else {
        let remaining = state.deadline == nil ? state.seconds : 0
        Text(String(format: "%d:%02d", remaining / 60, remaining % 60))
      }
    }
    .lineLimit(1)
    .monospacedDigit()
    .multilineTextAlignment(.center)
  }
}
