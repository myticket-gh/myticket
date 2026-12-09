export function LineupRow({ name, role, time }: { name: string; role: string; time: string }) {
  return (
    <div className="sc-row">
      <span>{name}</span>
      <span>
        {role} · {time}
      </span>
    </div>
  );
}

export function GoodToKnowRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="sc-row">
      <span>{label}</span>
      <span>{value}</span>
    </div>
  );
}

export function HostRow({ name, detail }: { name: string; detail: string }) {
  return (
    <div className="sc-row">
      <span>{name}</span>
      <span>{detail}</span>
    </div>
  );
}
