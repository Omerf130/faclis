/** Motion props for the mobile drawer — instant when the user prefers reduced motion. */
export function mobileNavDrawerMotion(reduceMotion: boolean | null) {
  if (reduceMotion) {
    return {
      overlay: { duration: 0 },
      drawer: { duration: 0 },
      drawerInitial: { x: 0 as const },
      drawerExit: { x: 0 as const },
    };
  }
  return {
    overlay: { duration: 0.18 },
    drawer: { type: "spring" as const, stiffness: 420, damping: 38 },
    drawerInitial: { x: "100%" as const },
    drawerExit: { x: "100%" as const },
  };
}