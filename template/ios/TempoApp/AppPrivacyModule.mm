#import <AppSpecs/AppSpecs.h>
#import <React/RCTUtils.h>
#import <UIKit/UIKit.h>
#import <time.h>

/** Hides the content while the app is not active, and tells JavaScript how long the app was away. */
@interface AppPrivacyModule : NativeAppPrivacySpecBase <NativeAppPrivacySpec>
@end

@implementation AppPrivacyModule {
  BOOL _isHidden;
  UIWindow *_cover;
  uint64_t _leftAt;
}

+ (NSString *)moduleName
{
  return @"AppPrivacyModule";
}

- (std::shared_ptr<facebook::react::TurboModule>)getTurboModule:
    (const facebook::react::ObjCTurboModule::InitParams &)params
{
  return std::make_shared<facebook::react::NativeAppPrivacySpecJSI>(params);
}

- (instancetype)init
{
  if (self = [super init]) {
    NSNotificationCenter *center = NSNotificationCenter.defaultCenter;
    [center addObserver:self selector:@selector(willResignActive) name:UIApplicationWillResignActiveNotification object:nil];
    [center addObserver:self selector:@selector(didEnterBackground) name:UIApplicationDidEnterBackgroundNotification object:nil];
    [center addObserver:self selector:@selector(didBecomeActive) name:UIApplicationDidBecomeActiveNotification object:nil];
  }
  return self;
}

- (void)invalidate
{
  [NSNotificationCenter.defaultCenter removeObserver:self];
  RCTExecuteOnMainQueue(^{
    [self removeCover];
  });
}

// CLOCK_MONOTONIC goes on while the phone sleeps, and changing the date does not move it.
- (uint64_t)now
{
  return clock_gettime_nsec_np(CLOCK_MONOTONIC);
}

- (void)setContentHidden:(BOOL)isHidden
{
  RCTExecuteOnMainQueue(^{
    self->_isHidden = isHidden;
    if (!isHidden) {
      [self removeCover];
    }
  });
}

// The system takes its picture for the app switcher after this, so the cover is in it.
- (void)willResignActive
{
  if (!_isHidden || _cover) {
    return;
  }
  UIWindowScene *scene = nil;
  for (UIScene *candidate in UIApplication.sharedApplication.connectedScenes) {
    if ([candidate isKindOfClass:UIWindowScene.class] &&
        candidate.activationState != UISceneActivationStateUnattached) {
      scene = (UIWindowScene *)candidate;
      break;
    }
  }
  if (!scene) {
    return;
  }
  // A window of its own lies over dialogs and sheets too. It shows what the app shows at start.
  _cover = [[UIWindow alloc] initWithWindowScene:scene];
  NSString *storyboard = [NSBundle.mainBundle objectForInfoDictionaryKey:@"UILaunchStoryboardName"];
  _cover.rootViewController = storyboard
      ? [[UIStoryboard storyboardWithName:storyboard bundle:nil] instantiateInitialViewController]
      : [UIViewController new];
  _cover.backgroundColor = UIColor.systemBackgroundColor;
  _cover.windowLevel = UIWindowLevelAlert + 1;
  _cover.userInteractionEnabled = NO;
  _cover.hidden = NO;
}

- (void)didEnterBackground
{
  _leftAt = [self now];
  [self emitOnLeave];
}

- (void)didBecomeActive
{
  [self removeCover];
  if (_leftAt == 0) {
    return;
  }
  double milliseconds = (double)([self now] - _leftAt) / 1e6;
  _leftAt = 0;
  [self emitOnReturn:@(milliseconds)];
}

- (void)removeCover
{
  _cover.hidden = YES;
  _cover = nil;
}

@end
