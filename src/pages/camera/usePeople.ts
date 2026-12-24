import { useEffect, useState, type RefObject } from "react";
import { useQuery } from "@tanstack/react-query";
import { cameraService } from "@/api/services/camera.service";

/** One person the AI found: box = [x, y, w, h] as 0..1 of the picture; name only when the face was recognised. */
export type PersonBox = { box: number[]; staff_id: string | null; name: string; score?: number | null };
export type CameraPeople = { _id: string; at: string | null; fresh: boolean; people: PersonBox[] };

/**
 * Latest AI boxes (with names) of every camera. One shared query, so the
 * Overview tiles and the live window do not ask twice.
 * fast = every 2 s (live video on), otherwise every 15 s.
 */
export function usePeople(fast: boolean, enabled = true) {
  const { data } = useQuery({
    queryKey: ["camera-people"],
    queryFn: (): Promise<{ cameras?: CameraPeople[] }> => cameraService.getPeople(),
    refetchInterval: fast ? 2000 : 15000,
    enabled,
  });
  const map = new Map<string, CameraPeople>();
  for (const c of data?.cameras || []) map.set(String(c._id), c);
  return map;
}

// Boxes older than this (vs. now) are hidden on live video: the person has moved on.
const LIVE_BOX_MAX_AGE_MS = 8000;

/** True when the AI boxes are recent enough to draw on live video. */
export const liveBoxesFresh = (at: string | null | undefined, now = Date.now()) => !!at && now - new Date(at).getTime() < LIVE_BOX_MAX_AGE_MS;

/** Where a picture of this shape sits inside a box (object-fit: contain), in px. */
export function fitRect(boxW: number, boxH: number, ratio: number) {
  if (!boxW || !boxH || !ratio) return { left: 0, top: 0, width: boxW, height: boxH };
  const width = Math.min(boxW, boxH * ratio);
  const height = width / ratio;
  return { left: (boxW - width) / 2, top: (boxH - height) / 2, width, height };
}

/** Size of an element, kept up to date. */
export function useBoxSize(ref: RefObject<HTMLElement>) {
  const [size, setSize] = useState({ w: 0, h: 0 });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const read = () => {
      const r = el.getBoundingClientRect();
      setSize((s) => (s.w === r.width && s.h === r.height ? s : { w: r.width, h: r.height }));
    };
    read();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref]);
  return size;
}
