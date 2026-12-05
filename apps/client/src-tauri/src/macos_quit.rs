use objc2::rc::Retained;
use objc2::runtime::{AnyObject, NSObject, NSObjectProtocol, ProtocolObject, Sel};
use objc2::{define_class, msg_send, DefinedClass, MainThreadMarker, MainThreadOnly};
use objc2_app_kit::{NSApplication, NSApplicationDelegate, NSApplicationTerminateReply};
use std::cell::Cell;
use tauri::{AppHandle, Manager};

thread_local! {
    static QUIT_PENDING: Cell<bool> = const { Cell::new(false) };
}

pub fn finish(allow: bool) {
    if QUIT_PENDING.replace(false) {
        let mtm = MainThreadMarker::new().expect("answer AppKit on the main thread");
        NSApplication::sharedApplication(mtm).replyToApplicationShouldTerminate(allow);
    }
}

#[tauri::command]
pub fn cancel_app_quit(app: AppHandle) -> Result<(), String> {
    app.run_on_main_thread(|| finish(false))
        .map_err(|e| e.to_string())
}

struct Delegates {
    original: Retained<ProtocolObject<dyn NSApplicationDelegate>>,
    app: AppHandle,
}

define_class!(
    #[unsafe(super(NSObject))]
    #[thread_kind = MainThreadOnly]
    #[name = "WeNoteQuitDelegate"]
    #[ivars = Delegates]
    struct QuitDelegate;

    unsafe impl NSObjectProtocol for QuitDelegate {
        #[unsafe(method(respondsToSelector:))]
        fn responds_to(&self, selector: Sel) -> bool {
            let local: bool = unsafe { msg_send![super(self), respondsToSelector: selector] };
            local || self.ivars().original.respondsToSelector(selector)
        }
    }

    impl QuitDelegate {
        // Keep Tauri's original delegate for all other AppKit lifecycle messages.
        #[unsafe(method(forwardingTargetForSelector:))]
        fn forward(&self, _selector: Sel) -> &AnyObject {
            self.ivars().original.as_ref()
        }
    }

    unsafe impl NSApplicationDelegate for QuitDelegate {
        #[unsafe(method(applicationShouldTerminate:))]
        fn should_terminate(&self, sender: &NSApplication) -> NSApplicationTerminateReply {
            let Some(main) = self.ivars().app.get_webview_window("main") else {
                return NSApplicationTerminateReply::TerminateNow;
            };
            // Menu, Cmd+Q and Dock quit bypass Tauri's window close event. Closing
            // the single main window will quit the app after the editor agrees.
            if QUIT_PENDING.replace(true) {
                return NSApplicationTerminateReply::TerminateLater;
            }
            sender.unhide(None);
            let _ = main.unminimize();
            let _ = main.set_focus();
            if main.close().is_err() {
                QUIT_PENDING.set(false);
                return NSApplicationTerminateReply::TerminateCancel;
            }
            NSApplicationTerminateReply::TerminateLater
        }
    }
);

pub fn install(app: &AppHandle) -> Retained<ProtocolObject<dyn NSApplicationDelegate>> {
    let mtm = MainThreadMarker::new().expect("install the quit delegate on the main thread");
    let cocoa = NSApplication::sharedApplication(mtm);
    let original = cocoa.delegate().expect("Tauri application delegate");
    let allocated = QuitDelegate::alloc(mtm).set_ivars(Delegates {
        original,
        app: app.clone(),
    });
    let delegate: Retained<QuitDelegate> = unsafe { msg_send![super(allocated), init] };
    let delegate = ProtocolObject::from_retained(delegate);
    cocoa.setDelegate(Some(&delegate));
    delegate
}
