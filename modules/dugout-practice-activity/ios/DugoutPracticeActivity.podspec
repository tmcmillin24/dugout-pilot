Pod::Spec.new do |s|
  s.name = 'DugoutPracticeActivity'
  s.version = '1.0.0'
  s.summary = 'Local lock-screen controls for the Dugout Pilot practice timer'
  s.homepage = 'https://dugoutpilot.us'
  s.license = { :type => 'Proprietary' }
  s.author = 'Dugout Pilot'
  s.source = { :path => '.' }
  s.platform = :ios, '16.4'
  s.static_framework = true
  s.swift_version = '5.9'
  s.dependency 'ExpoModulesCore'
  s.source_files = '*.swift'
end
