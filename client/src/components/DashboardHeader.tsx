import { useState, useCallback, useEffect } from "react";
import { SidebarTrigger } from "@/components/ui/sidebar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Search, X } from "lucide-react";
import { NotificationDropdown } from "@/components/NotificationDropdown";
import { StatusIndicator } from "@/components/StatusIndicator";
import { TestModeToggle } from "@/components/TestModeToggle";
import { GasPriceDisplay } from "@/components/GasPriceDisplay";
import { WorkspaceAlerts } from "@/components/WorkspaceAlerts";

interface DashboardHeaderProps {
  title: string;
  subtitle?: string;
  rightContent?: React.ReactNode;
  showGasPrice?: boolean;
  showSearch?: boolean;
  onSearchChange?: (value: string) => void;
  searchValue?: string;
  searchPlaceholder?: string;
}

export function DashboardHeader({
  title,
  subtitle,
  rightContent,
  showGasPrice = false,
  showSearch = true,
  onSearchChange,
  searchValue: controlledSearchValue,
  searchPlaceholder = "Search...",
}: DashboardHeaderProps) {
  const [searchOpen, setSearchOpen] = useState(false);
  const [localSearch, setLocalSearch] = useState("");

  // Use controlled value if provided, otherwise use local state
  const search = controlledSearchValue !== undefined ? controlledSearchValue : localSearch;

  const handleSearchChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    if (controlledSearchValue === undefined) {
      setLocalSearch(value);
    }
    onSearchChange?.(value);
  }, [controlledSearchValue, onSearchChange]);

  const handleCloseSearch = useCallback(() => {
    setSearchOpen(false);
    if (controlledSearchValue === undefined) {
      setLocalSearch("");
    }
    onSearchChange?.("");
  }, [controlledSearchValue, onSearchChange]);

  const handleOpenSearch = useCallback(() => {
    setSearchOpen(true);
  }, []);

  return (
    <>
    <header
      className="flex items-center justify-between gap-2 sm:gap-4 px-3 sm:px-6 border-b border-border bg-card flex-shrink-0"
      style={{ height: 'var(--app-header-height)' }}
    >
      <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
        <SidebarTrigger className="h-6 w-6 flex-shrink-0" />
        <div className="min-w-[88px]">
          <h1 className="text-sm sm:text-base font-semibold leading-tight truncate">{title}</h1>
          {subtitle && (
            <p className="hidden sm:block text-xs text-muted-foreground mt-0.5 truncate">
              {subtitle}
            </p>
          )}
        </div>
      </div>
      <div className="flex items-center gap-1 sm:gap-2 flex-shrink-0">
        {/* Mobile: Show search icon button, Desktop: Show full search */}
        {showSearch && searchOpen ? (
          <div className="relative w-40 sm:w-48 flex items-center">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground z-10 pointer-events-none" />
            <Input
              aria-label="Search records" placeholder={searchPlaceholder}
              value={search}
              onChange={handleSearchChange}
              className="pl-8 pr-8 h-7 text-xs rounded-lg relative z-0"
              autoFocus
            />
            <Button
              variant="ghost"
              size="icon"
              className="absolute right-1 h-5 w-5"
              aria-label="Close search" onClick={handleCloseSearch}
            >
              <X className="h-3 w-3" />
            </Button>
          </div>
        ) : (
          <>
            {/* Gas price - hidden on mobile */}
            {showGasPrice && (
              <div className="hidden md:block">
                <GasPriceDisplay />
              </div>
            )}
            <NotificationDropdown />
            {/* Search icon button on mobile */}
            {showSearch && onSearchChange && (
              <>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-7 w-7 md:hidden"
                  aria-label="Search" onClick={handleOpenSearch}
                >
                  <Search className="h-4 w-4" />
                </Button>
                {/* Full search on desktop */}
                <div className="hidden md:block relative w-48">
                  <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground pointer-events-none z-10" />
                  <Input
                    placeholder={searchPlaceholder}
                    value={search}
                    onChange={handleSearchChange}
                    className="pl-8 h-7 text-xs rounded-lg relative z-0"
                  />
                </div>
              </>
            )}
            <div className="hidden lg:block"><StatusIndicator /></div>
            <div className="max-sm:[&_label]:hidden"><TestModeToggle /></div>
            {rightContent && (
              <div className="flex items-center gap-1 sm:gap-2 max-sm:[&_button]:h-8 max-sm:[&_button]:px-2.5 max-sm:[&_button]:text-xs max-sm:[&_svg]:mr-1">
                {rightContent}
              </div>
            )}
          </>
        )}
      </div>
    </header>
    <WorkspaceAlerts />
    </>
  );
}
