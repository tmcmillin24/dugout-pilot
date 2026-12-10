import ActivityKit
import Foundation
import SwiftUI
import WidgetKit

@main
struct PracticeTimerWidget: Widget {
  var body: some WidgetConfiguration {
    ActivityConfiguration(for: PracticeActivityAttributes.self) { context in
      VStack(alignment: .leading, spacing: 10) {
        HStack {
          Text("DUGOUT PILOT").font(.caption2.bold()).tracking(1.2)
          Spacer()
          Text("DRILL \(context.state.index + 1) OF \(context.state.count)").font(.caption2.bold())
        }
        .foregroundStyle(Color(red: 1, green: 0.66, blue: 0.46))
        HStack(alignment: .top) {
          VStack(alignment: .leading, spacing: 4) {
            Text(context.state.drill).font(.headline).lineLimit(2)
            if let next = context.state.nextDrill {
              Text("Next: \(next)").font(.caption).lineLimit(1).foregroundStyle(.white.opacity(0.75))
            }
          }
          Spacer()
          countdown(context.state).font(.title2.bold()).frame(minWidth: 64, alignment: .trailing)
        }
        HStack(spacing: 12) {
          if let deadline = context.state.deadline {
            TimelineView(.explicit([.now, deadline])) { timing in
              if timing.date < deadline {
                action("Pause", icon: "pause.fill", "pause", context)
              } else {
                Text("Drill complete").font(.subheadline.bold())
              }
            }
          } else {
            action("Start / Resume", icon: "play.fill", "start", context)
          }
          if context.state.nextDrill != nil {
            action("Next drill", icon: "forward.end.fill", "next", context)
          }
        }.font(.subheadline.bold())
      }
      .foregroundStyle(.white)
      .padding(16)
      .activityBackgroundTint(Color(red: 0.03, green: 0.13, blue: 0.22))
      .activitySystemActionForegroundColor(.white)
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

  private func action(_ label: String, icon: String, _ command: String, _ context: ActivityViewContext<PracticeActivityAttributes>) -> some View {
    Button(intent: PracticeTimerIntent(command, activityID: context.activityID)) {
      Label(label, systemImage: icon)
    }
    .buttonStyle(.bordered)
    .tint(.white)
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
