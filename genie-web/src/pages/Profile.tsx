import { useState, type FormEvent } from "react";
import { Link } from "react-router";
import { diets, type ProfileInput } from "@/types/auth";
import { useAuth } from "@/stores/auth";

export function Profile() {
  const {
    profile,
    session,
    profileState,
    profileError,
    loadProfile,
    saveProfile,
  } = useAuth();
  const [issue, setIssue] = useState("");
  const [dirty, setDirty] = useState(false);
  const saving = profileState === "saving";
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const read = (key: string) => String(fields.get(key) ?? "").trim();
    const allergens = read("allergens")
      .split(",")
      .map((a) => a.trim())
      .filter(Boolean);
    if (allergens.length > 30 || allergens.some((a) => a.length > 50)) {
      setIssue("Use up to 30 allergens with at most 50 characters each.");
      return;
    }
    const diet = diets.find((d) => d === read("diet"));
    if (!diet || !read("city") || !read("address")) {
      setIssue("Enter your city and delivery address.");
      return;
    }
    const values: ProfileInput = {
      diet,
      allergens,
      budget: read("budget"),
      city: read("city"),
      address: read("address"),
      latitude: Number(read("latitude")),
      longitude: Number(read("longitude")),
    };
    if (
      !/^\d{1,8}(\.\d{1,2})?$/.test(values.budget) ||
      Number(values.budget) <= 0
    ) {
      setIssue("Enter a positive budget with up to two decimal places.");
      return;
    }
    setIssue("");
    setDirty(false);
    void saveProfile(values);
  }
  return (
    <section className="account-card max-w-xl">
      <Link to="/" className="text-sm font-semibold text-primary-edge">
        ← Back to Genie
      </Link>
      <h1 className="mt-5 text-3xl font-bold tracking-tight">Your profile</h1>
      <p className="mt-2 wrap-anywhere">
        {session?.user.name} · {session?.user.email}
      </p>
      {profileState === "loading" || profileState === "idle" ? (
        <p className="mt-6" role="status">
          Loading profile…
        </p>
      ) : profileState === "failed" ? (
        <div className="mt-6">
          <p role="alert">{profileError?.message}</p>
          <button
            className="primary-action mt-3"
            onClick={() => void loadProfile()}
          >
            Try again
          </button>
        </div>
      ) : (
        <form
          key={profile?.updated_at ?? "new"}
          className="profile-form"
          onSubmit={submit}
          onChange={() => {
            setDirty(true);
            setIssue("");
          }}
        >
          <fieldset disabled={saving}>
            <legend>Food preferences</legend>
            <div className="grid gap-4 sm:grid-cols-2">
              <label>
                Diet
                <select name="diet" defaultValue={profile?.diet ?? "veg"}>
                  <option value="veg">Vegetarian</option>
                  <option value="jain">Jain</option>
                  <option value="eggetarian">Eggetarian</option>
                  <option value="nonveg">Non-vegetarian</option>
                </select>
              </label>
              <label>
                Budget (₹)
                <input
                  type="number"
                  name="budget"
                  min="0.01"
                  max="99999999.99"
                  step="0.01"
                  required
                  defaultValue={profile?.budget ?? "500.00"}
                />
              </label>
            </div>
            <label>
              Allergens (comma-separated)
              <input
                name="allergens"
                defaultValue={profile?.allergens.join(", ")}
              />
            </label>
          </fieldset>
          <fieldset disabled={saving}>
            <legend>Delivery location</legend>
            <label>
              City
              <input
                required
                maxLength={50}
                autoComplete="address-level2"
                name="city"
                defaultValue={profile?.city}
              />
            </label>
            <label>
              Delivery address
              <textarea
                required
                maxLength={1000}
                rows={2}
                autoComplete="street-address"
                name="address"
                defaultValue={profile?.address}
              />
            </label>
            <p className="text-sm text-secondary">
              Include both coordinates when saving your delivery location.
            </p>
            <div className="grid gap-4 sm:grid-cols-2">
              <label>
                Latitude
                <input
                  required
                  type="number"
                  name="latitude"
                  step="any"
                  min={-90}
                  max={90}
                  defaultValue={profile?.latitude}
                />
              </label>
              <label>
                Longitude
                <input
                  required
                  type="number"
                  name="longitude"
                  step="any"
                  min={-180}
                  max={180}
                  defaultValue={profile?.longitude}
                />
              </label>
            </div>
          </fieldset>
          {(issue || profileError) && (
            <p role="alert" className="text-error">
              {issue || profileError?.message}
            </p>
          )}
          {profileState === "saved" && !dirty && (
            <p role="status" className="text-green-800">
              Profile saved.
            </p>
          )}
          <button className="primary-action w-full" disabled={saving}>
            {saving ? "Saving…" : profile ? "Save changes" : "Create profile"}
          </button>
        </form>
      )}
    </section>
  );
}
