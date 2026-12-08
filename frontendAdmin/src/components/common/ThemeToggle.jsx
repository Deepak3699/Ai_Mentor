import { Sun, Moon } from "lucide-react";
import { useTheme } from "../../context/ThemeContext";

const ThemeToggle = () => {
  const { setTheme, isDark } = useTheme();

  const toggleTheme = () => {
    // Always switch explicitly between light & dark
    if (isDark) {
      setTheme("light");
    } else {
      setTheme("dark");
    }
  };

  return (
    <button
      onClick={toggleTheme}
      title={isDark ? "Switch to Light Mode" : "Switch to Dark Mode"}
      className="w-9 h-9 rounded-full border border-slate-800 bg-slate-900/80 ring-1 ring-slate-400/60 hover:bg-slate-800 flex items-center justify-center transition-colors"
    >
      {isDark ? <Sun className="w-5 h-5 text-white" /> : <Moon className="w-5 h-5 text-white" />}
    </button>
  );
};

export default ThemeToggle;
