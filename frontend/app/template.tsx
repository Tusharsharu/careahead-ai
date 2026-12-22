// A template re-mounts on every navigation, so each screen fades in.
export default function Template({ children }: { children: React.ReactNode }) {
  return <div className="screen-in">{children}</div>;
}
