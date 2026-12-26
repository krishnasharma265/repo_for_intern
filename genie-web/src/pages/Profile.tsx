import { useState, type FormEvent } from "react";
import {
  CircleCheck,
  LoaderCircle,
  MapPin,
  SlidersHorizontal,
  UserRound,
} from "lucide-react";
import { Link } from "react-router";
import { diets, type ProfileInput } from "@/types/auth";
import { deliveryCities } from "@/api/catalog";
import { useCatalog } from "@/hooks/useCatalog";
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
  const { data: cities } = useCatalog(deliveryCities);
  const [cityIssue, setCityIssue] = useState("");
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
    const city = read("city").replace(/\s+/g, " ");
    const canonical = cities?.find(
      (c) => c.toLowerCase() === city.toLowerCase(),
    );
    if (cities && !canonical) {
      setCityIssue("Select a supported delivery city from the list.");
      event.currentTarget
        .querySelector<HTMLInputElement>('[name="city"]')
        ?.focus();
      return;
    }
    const values: ProfileInput = {
      diet,
      allergens,
      budget: read("budget"),
      city: canonical ?? city,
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
    <section className="surface-card profile-card">
      {profile?.delivery_city_supported === false && (
        <p role="alert" className="feedback tone-warning">
          Your saved delivery city is unsupported. Choose a city below and save
          your delivery details. Your cart will be kept.
        </p>
      )}
      <Link to="/" className="food-link min-h-11 w-fit">
        ← Back to Genie
      </Link>
      <h1 className="mt-1 text-page font-bold tracking-heading">
        Your profile
      </h1>
      <div className="flex items-center gap-3 mt-3 rounded-control p-3 bg-primary-soft">
        <UserRound aria-hidden size={22} className="text-primary-edge" />
        <div className="min-w-0 wrap-anywhere">
          <p className="font-semibold">{session?.user.name}</p>
          <p className="text-sm text-secondary">{session?.user.email}</p>
        </div>
      </div>
      {profileState === "loading" || profileState === "idle" ? (
        <p className="loading-inline mt-6" role="status">
          <LoaderCircle aria-hidden className="spinner" />
          Loading profile…
        </p>
      ) : profileState === "failed" ? (
        <div className="mt-6">
          <p role="alert" className="feedback tone-error">
            {profileError?.message}
          </p>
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
            <legend>
              <SlidersHorizontal aria-hidden size={18} />
              Food preferences
            </legend>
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
                aria-describedby="allergen-help"
                placeholder="For example, dairy, peanut"
                defaultValue={profile?.allergens.join(", ")}
              />
            </label>
            <p id="allergen-help" className="field-help">
              Matching uses exact catalog labels. Use dairy for milk and peanut
              for peanuts. Missing labels do not guarantee safety.
            </p>
          </fieldset>
          <fieldset disabled={saving}>
            <legend>
              <MapPin aria-hidden size={18} />
              Delivery location
            </legend>
            <label>
              City
              <input
                required
                maxLength={50}
                autoComplete="address-level2"
                name="city"
                list="delivery-cities"
                onChange={() => setCityIssue("")}
                aria-invalid={!!cityIssue}
                aria-describedby="city-help"
                defaultValue={profile?.city}
              />
            </label>
            <datalist id="delivery-cities">
              {cities?.map((c) => (
                <option key={c} value={c} />
              ))}
            </datalist>
            <p
              id="city-help"
              role={cityIssue ? "alert" : undefined}
              className={cityIssue ? "text-error" : "field-help"}
            >
              {cityIssue ||
                (cities
                  ? "Delivery cities: " + cities.join(", ")
                  : "Enter a city served by the restaurant catalog.")}
            </p>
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
            <p id="coordinate-help" className="field-help">
              Use the coordinates of your delivery address. Enter latitude first
              (−90 to 90), then longitude (−180 to 180).
            </p>
            <div className="grid gap-4 sm:grid-cols-2">
              <label>
                Latitude
                <input
                  required
                  type="number"
                  name="latitude"
                  aria-describedby="coordinate-help"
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
                  aria-describedby="coordinate-help"
                  step="any"
                  min={-180}
                  max={180}
                  defaultValue={profile?.longitude}
                />
              </label>
            </div>
          </fieldset>
          {(issue || profileError) && (
            <p role="alert" className="feedback tone-error">
              {issue || profileError?.message}
            </p>
          )}
          {profileState === "saved" && !dirty && (
            <p
              role="status"
              className="feedback tone-success flex items-center gap-2"
            >
              <CircleCheck aria-hidden size={18} />
              Profile saved.
            </p>
          )}
          <button
            className="primary-action w-full"
            disabled={saving}
            aria-busy={saving}
          >
            {saving && <LoaderCircle className="spinner" aria-hidden />}
            {saving ? "Saving…" : profile ? "Save changes" : "Create profile"}
          </button>
        </form>
      )}
    </section>
  );
}
