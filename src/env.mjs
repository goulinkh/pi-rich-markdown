/** Whether an on/off environment variable was set to off (0, off, false, no). */
export const isOff = (value) => /^(0|off|false|no)$/i.test(value?.trim() ?? "");
