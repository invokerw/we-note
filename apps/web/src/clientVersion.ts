const configuredVersion = import.meta.env.VITE_WENOTE_CLIENT_VERSION?.trim();

export const CLIENT_VERSION = configuredVersion || "0.1.0";
export const CLIENT_VERSION_HEADER = "X-WeNote-Client-Version";
