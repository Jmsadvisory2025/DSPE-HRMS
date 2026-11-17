import React, { useState, useEffect, useRef, useCallback } from "react";
import { createPortal } from "react-dom";
import { ChevronDown, Search, Check, Loader2, X } from "lucide-react";
import { cn } from "@/lib/utils";

export interface Option {
  value: string;
  label: string;
  description?: string;
}

export interface SearchableDropdownProps {
  options: Option[];
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  disabled?: boolean;
  loading?: boolean;
  multiple?: boolean;
  selectedValues?: string[];
  onSearchChange?: (term: string) => void;
  debounceMs?: number;
  selectedLabel?: string;
}

export const SearchableDropdown = ({
  options,
  value,
  onChange,
  placeholder,
  disabled = false,
  loading = false,
  multiple = false,
  selectedValues = [],
  onSearchChange,
  debounceMs = 300,
  selectedLabel,
}: SearchableDropdownProps) => {
  const [isOpen, setIsOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const wrapperRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const [dropdownStyle, setDropdownStyle] = useState<React.CSSProperties>({});

  const searchTermRef = useRef(searchTerm);
  searchTermRef.current = searchTerm;

  const onSearchChangeRef = useRef(onSearchChange);
  onSearchChangeRef.current = onSearchChange;

  const lastSearchedTermRef = useRef("");

  const triggerSearch = useCallback((term: string) => {
    if (!onSearchChangeRef.current) return;
    if (lastSearchedTermRef.current === term) return;
    lastSearchedTermRef.current = term;
    onSearchChangeRef.current(term);
  }, []);

  // Debounced search when user types (API-based search)
  const isInitialMount = useRef(true);
  useEffect(() => {
    if (isInitialMount.current) {
      isInitialMount.current = false;
      return;
    }
    if (!onSearchChange) return;

    const timer = setTimeout(() => {
      triggerSearch(searchTerm);
    }, debounceMs);

    return () => clearTimeout(timer);
  }, [searchTerm, onSearchChange, debounceMs, triggerSearch]);

  // Close on click outside (checks both the trigger wrapper AND the portal dropdown)
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as Node;
      const isInsideWrapper = wrapperRef.current?.contains(target);
      const isInsideDropdown = dropdownRef.current?.contains(target);
      if (!isInsideWrapper && !isInsideDropdown) {
        setIsOpen(false);
        if (searchTermRef.current) {
          setSearchTerm("");
          triggerSearch("");
        }
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [triggerSearch]);

  // Recalculate position when dropdown opens
  useEffect(() => {
    if (isOpen && buttonRef.current) {
      const rect = buttonRef.current.getBoundingClientRect();
      // Check if there's enough space below, otherwise flip above
      const spaceBelow = window.innerHeight - rect.bottom;
      const dropdownMaxH = 280; // max-h-60 + search bar
      const placeAbove = spaceBelow < dropdownMaxH && rect.top > dropdownMaxH;

      setDropdownStyle({
        position: 'fixed',
        ...(placeAbove
          ? { bottom: window.innerHeight - rect.top + 4 }
          : { top: rect.bottom + 4 }),
        left: rect.left,
        width: rect.width,
        zIndex: 9999,
      });
    }
  }, [isOpen]);

  const filteredOptions = options.filter((opt) => {
    const term = searchTerm.toLowerCase();
    return opt.label.toLowerCase().includes(term) ||
      (opt.description && opt.description.toLowerCase().includes(term));
  });

  const displayOptions = onSearchChange ? options : filteredOptions;
  const selectedOption = options.find((opt) => opt.value === value);
  const displayLabel = selectedOption?.label || selectedLabel;

  const handleToggle = () => {
    if (disabled) return;
    if (isOpen) {
      setIsOpen(false);
      if (searchTerm) {
        setSearchTerm("");
        triggerSearch("");
      }
    } else {
      setIsOpen(true);
    }
  };

  // Dropdown content rendered via portal
  const dropdownContent = isOpen && !disabled ? createPortal(
    <div
      ref={dropdownRef}
      className="max-h-60 overflow-hidden rounded-md border bg-popover text-popover-foreground shadow-lg animate-in fade-in-0 zoom-in-95"
      style={dropdownStyle}
    >
      <div className="flex items-center border-b px-3">
        {loading ? (
          <Loader2 className="mr-2 h-4 w-4 shrink-0 animate-spin text-muted-foreground" />
        ) : (
          <Search className="mr-2 h-4 w-4 shrink-0 opacity-50" />
        )}
        <input
          ref={(input) => input?.focus({ preventScroll: true })}
          type="text"
          placeholder="Search..."
          className="flex h-10 w-full rounded-md bg-transparent py-3 text-sm outline-none placeholder:text-muted-foreground disabled:cursor-not-allowed disabled:opacity-50"
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              triggerSearch(searchTerm);
            }
          }}
        />
        {searchTerm && (
          <button
            type="button"
            onClick={() => {
              setSearchTerm("");
              triggerSearch("");
            }}
            className="p-1 hover:bg-accent rounded-sm text-muted-foreground hover:text-foreground text-xs"
            title="Clear search"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>
      <div className="max-h-[200px] overflow-y-auto p-1.5 space-y-0.5">
        {loading && displayOptions.length === 0 ? (
          <div className="py-6 flex items-center justify-center text-sm text-muted-foreground gap-2">
            <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
            <span>Searching...</span>
          </div>
        ) : displayOptions.length === 0 ? (
          <div className="py-6 text-center text-sm text-muted-foreground">
            No results found.
          </div>
        ) : (
          displayOptions.map((opt) => (
            <div
              key={opt.value}
              onClick={() => {
                onChange(opt.value);
                if (!multiple) {
                  setIsOpen(false);
                  if (searchTerm) {
                    setSearchTerm("");
                    triggerSearch("");
                  }
                }
              }}
              className={cn(
                "relative flex cursor-pointer select-none items-center rounded-md px-3 py-2 text-sm outline-none transition-colors",
                "hover:bg-accent hover:text-accent-foreground",
                !multiple && value === opt.value && "bg-accent text-accent-foreground",
                multiple && selectedValues.includes(opt.value) && "bg-accent/10"
              )}
            >
              {multiple && (
                <div className={cn(
                  "mr-3 flex h-4 w-4 shrink-0 items-center justify-center rounded-[4px] border",
                  selectedValues.includes(opt.value) 
                    ? "bg-primary border-primary text-primary-foreground" 
                    : "border-primary/50"
                )}>
                  {selectedValues.includes(opt.value) && <Check className="h-3 w-3 font-bold" />}
                </div>
              )}
              <div className="flex-1 overflow-hidden">
                <div className="truncate">{opt.label}</div>
                {opt.description && (
                  <div className="truncate text-xs opacity-70 mt-0.5">
                    {opt.description}
                  </div>
                )}
              </div>
              {!multiple && value === opt.value && (
                <Check className="ml-2 h-4 w-4 shrink-0" />
              )}
            </div>
          ))
        )}
      </div>
    </div>,
    document.body
  ) : null;

  return (
    <div className="relative w-full" ref={wrapperRef}>
      <button
        ref={buttonRef}
        type="button"
        disabled={disabled}
        onClick={handleToggle}
        className={cn(
          "flex w-full items-center justify-between rounded-lg border border-input bg-transparent px-3 py-2 text-sm shadow-sm transition-colors",
          "focus:outline-none focus:ring-1 focus:ring-ring disabled:cursor-not-allowed disabled:opacity-50",
          isOpen && "ring-1 ring-ring",
        )}
      >
        <span
          className={cn("truncate", !displayLabel && "text-muted-foreground")}
        >
          {loading && !displayLabel
            ? "Loading..."
            : displayLabel
              ? displayLabel
              : placeholder}
        </span>
        <ChevronDown className="h-4 w-4 opacity-50 shrink-0" />
      </button>

      {dropdownContent}
    </div>
  );
};
