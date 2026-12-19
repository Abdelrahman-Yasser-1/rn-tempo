/** Shown in place of a phone address and its QR codes while the backend does not listen on the network (M2). */
export function NetworkOffNotice({ onSettings }: Readonly<{ onSettings?: (() => void) | undefined }>) {
  return (
    <p className="signal-muted" role="note">
      This backend listens on this Mac only. Turn on Listen on your network in Settings › Server to use it from a phone.
      {onSettings === undefined ? null : (
        <>
          {' '}
          <button type="button" className="signal-quiet" onClick={onSettings}>
            Open Settings
          </button>
        </>
      )}
    </p>
  );
}
