export const fullscreenSupported = () => Boolean(document.fullscreenEnabled || document.webkitFullscreenEnabled);

export const isFullscreen = () => Boolean(document.fullscreenElement || document.webkitFullscreenElement);

export function toggleFullscreen() {
  if (isFullscreen()) {
    const exit = document.exitFullscreen || document.webkitExitFullscreen;
    if (exit) exit.call(document);
    return;
  }
  const element = document.documentElement;
  const request = element.requestFullscreen || element.webkitRequestFullscreen;
  if (!request) return;
  const result = request.call(element);
  if (result && result.then) {
    result
      .then(() => {
        if (screen.orientation && screen.orientation.lock) return screen.orientation.lock('landscape').catch(() => {});
        return undefined;
      })
      .catch(() => {});
  }
}
