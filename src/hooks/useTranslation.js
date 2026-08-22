import { useSelector, useDispatch } from "react-redux";
import { setLanguage, syncPreferredLanguage } from "../redux/slices/languageSlice";
import STRINGS from "../constants/strings";

/**
 * Returns current language and full translated strings for the app.
 * Use t.common, t.login, t.appointments, etc. Fallback to Spanish if key missing in current lang.
 */
export function useTranslation() {
  const dispatch = useDispatch();
  const language = useSelector((state) => state.language?.language) || "es";
  const t = STRINGS[language] || STRINGS.es;

  const setLang = (code) => {
    dispatch(setLanguage(code));
    // Persist to the account so notifications/emails follow this choice.
    dispatch(syncPreferredLanguage(code));
  };

  return { language, t, setLanguage: setLang };
}

export default useTranslation;
