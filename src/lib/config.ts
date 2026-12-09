/** Firebase 설정이 있는지 (firebase SDK 를 불러오지 않고 확인) */
export const onlineConfigured = import.meta.env.VITE_USE_EMULATOR === 'true' || !!import.meta.env.VITE_FIREBASE_API_KEY;
