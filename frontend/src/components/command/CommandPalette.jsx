import React, { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Search, X, CornerDownLeft, ArrowUp, ArrowDown } from "lucide-react";
import { useTranslation } from "react-i18next";
import { apiFetch as fetch } from "../../lib/api";
import API_BASE_URL from "../../lib/api";

const CommandPalette = ({ open, onClose }) => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const inputRef = useRef(null);
  const previousFocusRef = useRef(null);
  const [navigationItems, setNavigationItems] = useState([]);
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open) return;
    previousFocusRef.current = document.activeElement;

    let isMounted = true;

    const loadNavigationItems = async () => {
      try {
        setLoading(true);
        const token = localStorage.getItem("token");
        if (!token) return;

        const response = await fetch(`${API_BASE_URL}/api/sidebar/navigation`, {
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
        });

        if (!response.ok) return;

        const data = await response.json();
        if (isMounted && Array.isArray(data)) {
          setNavigationItems(data);
        }
      } catch (error) {
        console.error("Failed to load command palette navigation:", error);
      } finally {
        if (isMounted) setLoading(false);
      }
    };

    loadNavigationItems();
    setQuery("");
    setActiveIndex(0);

    requestAnimationFrame(() => inputRef.current?.focus());

    return () => {
      isMounted = false;
    };
  }, [open]);

  const filteredItems = useMemo(() => {
    const searchTerm = query.trim().toLowerCase();

    return navigationItems
      .filter((item) => item?.id && typeof item.path === "string" && item.path)
      .map((item) => ({
        ...item,
        label: t(`nav.${item.id}`),
      }))
      .filter((item) => {
        if (!searchTerm) return true;

        return (
          String(item.label).toLowerCase().includes(searchTerm) ||
          String(item.id).toLowerCase().replace(/[_-]/g, " ").includes(searchTerm) ||
          item.path.toLowerCase().includes(searchTerm)
        );
      });
  }, [navigationItems, query, t]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  const closePalette = () => {
    closePalette();
    requestAnimationFrame(() => previousFocusRef.current?.focus());
  };

  const selectItem = (item) => {
    if (!item) return;
    navigate(item.path);
    closePalette();
    requestAnimationFrame(() => previousFocusRef.current?.focus());
  };

  const handleKeyDown = (event) => {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActiveIndex((current) =>
        filteredItems.length ? (current + 1) % filteredItems.length : 0,
      );
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveIndex((current) =>
        filteredItems.length ? (current - 1 + filteredItems.length) % filteredItems.length : 0,
      );
    } else if (event.key === "Enter") {
      event.preventDefault();
      selectItem(filteredItems[activeIndex]);
    } else if (event.key === "Escape") {
      event.preventDefault();
      onClose();
    }
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[300] flex items-start justify-center bg-black/60 px-4 pt-[15vh] backdrop-blur-sm"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) closePalette();
      }}
    >
      <section
        role="dialog"
        onKeyDown={(event) => {
          if (event.key !== "Tab") return;

          const focusableElements = event.currentTarget.querySelectorAll(
            "input:not([disabled]), button:not([disabled])",
          );

          const first = focusableElements[0];
          const last = focusableElements[focusableElements.length - 1];

          if (event.shiftKey && document.activeElement === first) {
            event.preventDefault();
            last.focus();
          } else if (!event.shiftKey && document.activeElement === last) {
            event.preventDefault();
            first.focus();
          }
        }}
        aria-modal="true"
        aria-labelledby="command-palette-title"
        className="w-full max-w-xl overflow-hidden rounded-2xl border border-border bg-card shadow-2xl"
      >
        <h2 id="command-palette-title" className="sr-only">
          Command Palette
        </h2>

        <div className="flex items-center gap-3 border-b border-border px-4">
          <Search className="h-5 w-5 shrink-0 text-muted-foreground" />
          <input
            ref={inputRef}
            type="text"
            role="combobox"
            aria-label="Search commands"
            aria-expanded="true"
            aria-controls="command-palette-results"
            aria-autocomplete="list"
            placeholder="Search pages and commands..."
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={handleKeyDown}
            className="h-14 min-w-0 flex-1 bg-transparent text-foreground outline-none placeholder:text-muted-foreground"
          />
          <button
            type="button"
            onClick={closePalette}
            aria-label="Close command palette"
            className="rounded-lg p-2 text-muted-foreground transition hover:bg-canvas-alt hover:text-foreground"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div
          id="command-palette-results"
          role="listbox"
          aria-label="Available navigation commands"
          className="max-h-80 overflow-y-auto p-2"
        >
          {loading ? (
            <p className="px-3 py-8 text-center text-sm text-muted-foreground">
              Loading commands...
            </p>
          ) : filteredItems.length > 0 ? (
            filteredItems.map((item, index) => (
              <button
                key={`${item.id}-${item.path}`}
                type="button"
                role="option"
                aria-selected={activeIndex === index}
                onMouseEnter={() => setActiveIndex(index)}
                onClick={() => selectItem(item)}
                className={`flex w-full items-center justify-between rounded-xl px-3 py-3 text-left text-sm transition ${
                  activeIndex === index
                    ? "bg-[#2f5cc4]/10 text-[#2f5cc4]"
                    : "text-foreground hover:bg-canvas-alt"
                }`}
              >
                <span className="font-medium">{item.label}</span>
                {activeIndex === index && <CornerDownLeft className="h-4 w-4 shrink-0" />}
              </button>
            ))
          ) : (
            <p className="px-3 py-8 text-center text-sm text-muted-foreground">
              No commands found.
            </p>
          )}
        </div>

        <div className="flex items-center gap-4 border-t border-border px-4 py-3 text-xs text-muted-foreground">
          <span className="flex items-center gap-1">
            <ArrowUp className="h-3 w-3" />
            <ArrowDown className="h-3 w-3" />
            Navigate
          </span>
          <span className="flex items-center gap-1">
            <CornerDownLeft className="h-3 w-3" />
            Select
          </span>
          <span>Esc to close</span>
        </div>
      </section>
    </div>
  );
};

export default CommandPalette;
