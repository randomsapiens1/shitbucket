import SWRegistration from "@/components/ui/SWRegistration";

// Everything under this group is the tool itself (app, login, invite).
// Only the tool registers the service worker; the landing page stays a plain site.
export const metadata = {
  robots: { index: false, follow: false },
};

export default function ToolLayout({ children }) {
  return (
    <>
      {children}
      <SWRegistration />
    </>
  );
}
