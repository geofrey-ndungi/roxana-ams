// Profile photos open only with a login, which an <img> can't send. So they are
// loaded here, and the <img> gets the copy in the browser's memory.

import api from "./axios";

const loading = new Map(); // address -> promise of the copy
const ready = new Map(); // address -> the copy

export const readyPhoto = (address) => ready.get(address);

export function loadPhoto(address) {
  if (!loading.has(address)) {
    const request = api
      .get(address, { responseType: "blob" })
      .then(({ data }) => {
        const copy = URL.createObjectURL(data);
        // Signed out while it was loading: don't keep it
        if (loading.get(address) === request) ready.set(address, copy);
        else URL.revokeObjectURL(copy);
        return copy;
      })
      .catch((error) => {
        // The next page tries again
        if (loading.get(address) === request) loading.delete(address);
        throw error;
      });
    loading.set(address, request);
  }
  return loading.get(address);
}

// After signing out, no photo stays behind for the next person
export function forgetPhotos() {
  ready.forEach((copy) => URL.revokeObjectURL(copy));
  ready.clear();
  loading.clear();
}
