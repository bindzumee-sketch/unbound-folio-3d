export const modalState = { count: 0 };

export function trackModal() {
  modalState.count += 1;
  let released = false;
  return () => {
    if (released) return;
    released = true;
    modalState.count = Math.max(0, modalState.count - 1);
  };
}
