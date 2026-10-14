import ExpoModulesCore
import ExpoNotifications
import UserNotifications

/**
 Snooze buttons on routine reminders ("Snooze 15 min", "Snooze 1 hour"). iOS presents the reminder
 itself and doesn't run JavaScript for a button that leaves the app closed, so the snooze is
 handled here: the reminder is scheduled again, unchanged, after the chosen delay.
 */
public class ReminderSnoozeAppDelegateSubscriber: ExpoAppDelegateSubscriber {
  public func application(
    _ application: UIApplication,
    didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]? = nil
  ) -> Bool {
    // Registered before iOS delivers the button tap that launched the app in the background.
    NotificationCenterManager.shared.addDelegate(ReminderSnoozeHandler.shared)
    return true
  }
}

// Stateless, so sharing one instance across threads is safe.
final class ReminderSnoozeHandler: NotificationDelegate, @unchecked Sendable {
  static let shared = ReminderSnoozeHandler()

  // Keep in sync with SNOOZE_ACTIONS in src/lib/routine-schedule.ts.
  private static let delays: [String: TimeInterval] = [
    "snooze-15": 15 * 60,
    "snooze-60": 60 * 60,
  ]

  func didReceive(_ response: UNNotificationResponse, completionHandler: @escaping () -> Void) -> Bool {
    guard let delay = Self.delays[response.actionIdentifier],
          let content = response.notification.request.content.mutableCopy() as? UNMutableNotificationContent
    else {
      return false
    }
    // One snoozed copy per task: snoozing again replaces the earlier one.
    let info = content.userInfo
    let identifier = [info["routineId"], info["date"], info["slot"]].compactMap { $0 as? String }.joined(separator: ":")
    let request = UNNotificationRequest(
      identifier: "snooze:\(identifier.isEmpty ? response.notification.request.identifier : identifier)",
      content: content,
      trigger: UNTimeIntervalNotificationTrigger(timeInterval: delay, repeats: false)
    )
    UNUserNotificationCenter.current().add(request) { error in
      if let error {
        NSLog("[neem-reminders] Snoozing the reminder failed: \(error.localizedDescription)")
      }
    }
    return true
  }
}
