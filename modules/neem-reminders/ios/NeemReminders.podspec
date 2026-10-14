Pod::Spec.new do |s|
  s.name           = 'NeemReminders'
  s.version        = '1.0.0'
  s.summary        = 'Snooze buttons on Neem routine reminders'
  s.description    = 'Handles the snooze actions of routine reminder notifications natively on iOS.'
  s.author         = 'Neem'
  s.homepage       = 'https://github.com/HoucineBousfiha/neem-ai-app'
  s.license        = 'MIT'
  s.platforms      = { :ios => '16.4' }
  s.source         = { git: '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'
  s.dependency 'ExpoNotifications'

  s.pod_target_xcconfig = { 'DEFINES_MODULE' => 'YES' }
  s.source_files = '**/*.swift'
end
