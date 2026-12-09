import Flaticon from "./Flaticon";
import { useTheme } from "../../context/ThemeContext";

const ThemeToggle = () => {
  const themeCtx = useTheme();
  const isDark = Boolean(themeCtx?.isDark);
  const setTheme = themeCtx?.setTheme;

  const toggleTheme = () => {
    if (!setTheme) return;
    setTheme(isDark ? "light" : "dark");
  };

  return (
    <button
      type="button"
      onClick={toggleTheme}
      title={isDark ? "Switch to Light Mode" : "Switch to Dark Mode"}
      aria-label={isDark ? "Switch to Light Mode" : "Switch to Dark Mode"}
      className={`w-9 h-9 rounded-lg border flex items-center justify-center transition-colors ${
        isDark
          ? "border-zinc-800 bg-zinc-900 text-amber-400 hover:bg-zinc-800 hover:border-zinc-700"
          : "border-slate-200 bg-white text-slate-700 hover:bg-slate-100 hover:border-slate-300"
      }`}
    >
      <Flaticon name={isDark ? "sun" : "moon"} className="text-base" />
    </button>
  );
};

export default ThemeToggle;
