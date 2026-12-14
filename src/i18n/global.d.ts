import en from "../../messages/en.json";

// Message keys are checked against messages/en.json.
type Messages = typeof en;

declare global {
  interface IntlMessages extends Messages {}
}
