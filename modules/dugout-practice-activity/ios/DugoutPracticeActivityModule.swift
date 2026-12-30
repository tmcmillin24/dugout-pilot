import ExpoModulesCore

public class DugoutPracticeActivityModule: Module {
  public func definition() -> ModuleDefinition {
    Name("DugoutPracticeActivity")

    AsyncFunction("sync") { (json: String) async throws -> Bool in
      try await PracticeActivityStore.shared.sync(json)
    }
    AsyncFunction("read") { (sessionID: String) async -> String? in
      await PracticeActivityStore.shared.read(sessionID)
    }
    AsyncFunction("end") { (sessionID: String?) async in
      await PracticeActivityStore.shared.end(sessionID)
    }
  }
}
