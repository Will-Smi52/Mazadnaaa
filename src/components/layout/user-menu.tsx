"use client";

import { useRouter } from "next/navigation";
import { LogOut, User } from "lucide-react";
import { Link } from "@/i18n/routing";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";

interface UserMenuProps {
  fullName: string;
  avatarUrl?: string | null;
  signOutLabel: string;
}

export function UserMenu({ fullName, avatarUrl, signOutLabel }: UserMenuProps) {
  const router = useRouter();

  const handleSignOut = async () => {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.refresh();
  };

  return (
    <div className="flex items-center gap-1.5">
      <Link
        href="/account"
        className="flex items-center gap-2 rounded-full border border-border bg-elevated px-2.5 py-1 text-xs font-semibold text-ink-primary transition hover:border-emerald"
      >
        {avatarUrl ? (
          <img
            src={avatarUrl}
            alt={fullName}
            className="h-6 w-6 rounded-full object-cover"
          />
        ) : (
          <span className="flex h-6 w-6 items-center justify-center rounded-full bg-emerald/20 text-emerald">
            <User className="h-3.5 w-3.5" />
          </span>
        )}
        <span className="hidden max-w-[120px] truncate sm:inline">{fullName}</span>
      </Link>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        onClick={handleSignOut}
        title={signOutLabel}
        className="px-2 text-ink-muted hover:text-red-500"
      >
        <LogOut className="h-4 w-4" />
        <span className="hidden md:inline ms-1">{signOutLabel}</span>
      </Button>
    </div>
  );
}
