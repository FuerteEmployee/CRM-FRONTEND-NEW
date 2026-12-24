import { tr } from "@/lib/i18nText";
import type { PersonBox } from "./usePeople";

/** Boxes of the people the AI found, with the name of each recognised person. */
export function PeopleBoxes({ people, showScore = false }: { people: PersonBox[]; showScore?: boolean }) {
  return (
    <>
      {people.map((p, i) => {
        const [x, y, w, h] = p.box;
        const known = !!p.name;
        return (
          <div
            key={`${i}-${p.staff_id || ""}`}
            data-testid="person-box"
            className={`pointer-events-none absolute rounded-sm border-2 ${known ? "border-emerald-400" : "border-amber-400"}`}
            style={{ left: `${x * 100}%`, top: `${y * 100}%`, width: `${w * 100}%`, height: `${h * 100}%` }}
          >
            <span
              data-testid="person-label"
              className={`absolute -top-4 left-[-2px] max-w-[160px] truncate whitespace-nowrap rounded-sm px-1 text-[10px] font-semibold leading-4 ${
                known ? "bg-emerald-500 text-white" : "bg-amber-400 text-slate-900"
              }`}
            >
              {known ? p.name : tr("Unknown")}
              {known && showScore && typeof p.score === "number" && <span className="ml-1 font-normal opacity-90">{p.score.toFixed(2)}</span>}
            </span>
          </div>
        );
      })}
    </>
  );
}
