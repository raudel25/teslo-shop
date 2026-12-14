import en from "../../messages/en.json";
import { FORMATS, Locale } from "./config";

// Message keys are checked against messages/en.json.
declare module "next-intl" {
  interface AppConfig {
    Locale: Locale;
    Messages: typeof en;
    Formats: typeof FORMATS;
  }
}
