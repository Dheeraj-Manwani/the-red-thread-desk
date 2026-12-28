import { BookOpen, Package, Snowflake } from "lucide-react";

/**
 * Screens you set up once and rarely reopen. They're listed on Settings, not in the menu (the "Jump to…" search
 * still finds them). Shared by the menu and the Settings page.
 */
export const setupScreens = [
  { href: "/packages", label: "Packages", icon: Package, hint: "Your prices. Used for payment links and offers.", keywords: "prices products" },
  { href: "/catalogue", label: "Catalogue", icon: BookOpen, hint: "The designs you can show people in chat.", keywords: "designs feed" },
  { href: "/ice-breakers", label: "Ice breakers", icon: Snowflake, hint: "Starter questions people see when they first message you.", keywords: "starter questions" },
];
