/** A call member as these helpers need it: who, and whether they joined for video. */
export type CallMemberLike = { userId?: string; callIntent?: string };

/** "4:05", or "1:02:09" past an hour. */
export const formatElapsed = (seconds: number): string => {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  const pad = (n: number) => n.toString().padStart(2, '0');
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
};

/** The distinct people of a call, in the order they joined (a person on two devices once). */
export const callPeople = (members: CallMemberLike[]): string[] => {
  const seen = new Set<string>();
  members.forEach((member) => {
    if (member.userId) seen.add(member.userId);
  });
  return Array.from(seen);
};

/**
 * Whether the call screen shows the call's video instead of the circles of its people: the
 * user's camera is on, or someone joined for video. A voice call stays a ring of faces.
 */
export const showsVideo = (ownCamera: boolean, members: CallMemberLike[]): boolean =>
  ownCamera || members.some((member) => member.callIntent === 'video');
