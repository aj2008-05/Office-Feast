import { useState } from "react";
import { Navigate } from "react-router-dom";
import { useAuth } from "../hooks/useAuth.js";
import { ChristmasTree } from "../components/dashboard/ChristmasTree.jsx";
import { Button } from "../components/ui/Button.jsx";

const sampleEvents = [
  { name: "Winter Feast", dishes: ["Pumpkin soup", "Cinnamon rolls", "Vegetable pie"] },
  { name: "Hot Chocolate Social", dishes: ["Hot chocolate", "Gingerbread"] },
];

// Only component state. No live event IDs, shared storage or API calls.
export function DemoPage() {
  const { session, signOut } = useAuth();
  const [events, setEvents] = useState(sampleEvents);
  const [selected, setSelected] = useState(0);
  if (!session?.isDemo) return <Navigate to="/" replace />;
  const event = events[selected];

  function submit(formEvent) {
    formEvent.preventDefault();
    const form = formEvent.currentTarget;
    const value = form.elements.entry.value.trim();
    if (!value) return;
    if (form.id === "create-event") {
      setEvents([...events, { name: value, dishes: [] }]);
      setSelected(events.length);
    } else {
      setEvents(events.map((item, index) => index === selected
        ? { ...item, dishes: [...item.dishes, value] } : item));
    }
    form.reset();
  }

  return (
    <main className="winter-world min-h-screen px-4 py-8">
      <div className="mx-auto max-w-3xl space-y-5">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-2xl font-bold">Office Feast · Demo</h1>
          <Button variant="secondary" onClick={signOut}>Sign Out</Button>
        </header>
        <div className="winter-card space-y-4 bg-white p-5">
          <p>Explore with sample data. Changes stay in this tab and reset when you leave or refresh.</p>
          <form id="create-event" onSubmit={submit} className="flex flex-wrap gap-2">
            <input className="min-w-0 flex-1 rounded-lg border p-2" name="entry" maxLength={80}
              required pattern=".*\S.*" aria-label="Event name" placeholder="New event name" />
            <Button type="submit">Create Event</Button>
          </form>
          <label className="block font-semibold">Selected event
            <select className="mt-1 w-full rounded-lg border p-2" value={selected}
              onChange={e => setSelected(Number(e.target.value))}>
              {events.map((item, i) => <option key={i} value={i}>{item.name}</option>)}
            </select>
          </label>
        </div>
        <ChristmasTree key={selected} count={event.dishes.length} />
        <section className="winter-card space-y-4 bg-white p-5">
          <h2 className="text-xl font-bold">Sample RSVPs</h2>
          <p>Add a dish to hang another ornament on the tree.</p>
          <form key={selected} id="add-rsvp" onSubmit={submit} className="flex flex-wrap gap-2">
            <input className="min-w-0 flex-1 rounded-lg border p-2" name="entry" maxLength={80}
              required pattern=".*\S.*" aria-label="Dish name" placeholder="Dish name" />
            <Button type="submit">Add RSVP</Button>
          </form>
          <ul className="divide-y divide-hairline" aria-live="polite">
            {event.dishes.map((dish, i) => (
              <li key={i} className="flex items-center justify-between gap-3 py-2">
                <span className="break-all">{dish}</span>
                <Button size="sm" variant="ghost" aria-label={`Remove ${dish}`}
                  onClick={() => setEvents(events.map((item, index) => index === selected
                    ? { ...item, dishes: item.dishes.filter((_, j) => j !== i) } : item))}>
                  Remove
                </Button>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </main>
  );
}
