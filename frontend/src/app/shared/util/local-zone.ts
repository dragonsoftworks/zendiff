/** The reader's IANA time zone: timestamps in the UI show in local time, passed to `date` explicitly. */
export const LOCAL_ZONE: string =
  Intl.DateTimeFormat().resolvedOptions().timeZone;
