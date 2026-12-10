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
        HStack(alignment: .center, spacing: 12) {
          VStack(alignment: .leading, spacing: 3) {
            Text(context.state.drill)
              .font(.headline)
              .lineLimit(2)
            if let next = context.state.nextDrill {
              Text("Next: \(next)")
                .font(.caption)
                .foregroundStyle(navy.opacity(0.72))
                .lineLimit(1)
            }
          }
          Spacer(minLength: 0)
          countdown(context.state)
            .font(.system(size: 25, weight: .bold, design: .rounded))
            .foregroundStyle(.white)
            .frame(minWidth: 75)
            .padding(.vertical, 6)
            .background(navy, in: RoundedRectangle(cornerRadius: 10))
        }
        HStack(spacing: 8) {
          if let deadline = context.state.deadline {
            TimelineView(.explicit([.now, deadline])) { timing in
              if timing.date < deadline {
                action("Pause", icon: "pause.fill", "pause", context, tint: navy)
              } else {
                Text("Drill complete").font(.subheadline.weight(.semibold))
              }
            }
          } else {
            action("Start / Resume", icon: "play.fill", "start", context, tint: navy)
          }
          if context.state.nextDrill != nil {
            action("Next drill", icon: "forward.end.fill", "next", context, tint: navy)
          }
        }
        .font(.subheadline.weight(.semibold))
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
            HStack {
              if context.state.deadline == nil {
                action("Start / Resume", icon: "play.fill", "start", context)
              } else {
                action("Pause", icon: "pause.fill", "pause", context)
              }
              if context.state.nextDrill != nil {
                action("Next drill", icon: "forward.end.fill", "next", context)
              }
            }.font(.caption.bold())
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

  private func action(_ label: String, icon: String, _ command: String, _ context: ActivityViewContext<PracticeActivityAttributes>, tint: Color = .white) -> some View {
    Button(intent: PracticeTimerIntent(command, activityID: context.activityID)) {
      Label(label, systemImage: icon)
    }
    .buttonStyle(.bordered)
    .tint(tint)
  }

  @ViewBuilder
  private func countdown(_ state: PracticeActivityAttributes.ContentState) -> some View {
    if let end = state.deadline, end > .now {
      Text(timerInterval: Date.now...end, countsDown: true, showsHours: false).monospacedDigit()
    } else {
      Text(String(format: "%d:%02d", state.deadline == nil ? state.seconds / 60 : 0,
                  state.deadline == nil ? state.seconds % 60 : 0)).monospacedDigit()
    }
  }
}
