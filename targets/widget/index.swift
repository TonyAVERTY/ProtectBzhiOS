import WidgetKit
import SwiftUI

// ── Modèle de données partagé avec l'app React Native via l'App Group ──────────

let APP_GROUP = "group.fr.securebzh.mobile"
let STORAGE_KEY = "monitor_sites"

struct SiteEntry: Codable, Identifiable {
  var id: String { url }
  let name: String
  let url: String
  let status: String       // "online" | "offline" | "unknown"
  let uptime: Double?       // pourcentage de disponibilité
  let responseMs: Int?      // temps de réponse moyen
}

// ── Timeline provider : lit les sites épinglés depuis l'App Group ─────────────

struct MonitorEntry: TimelineEntry {
  let date: Date
  let sites: [SiteEntry]
}

struct Provider: TimelineProvider {
  func placeholder(in context: Context) -> MonitorEntry {
    MonitorEntry(date: Date(), sites: Self.sample)
  }

  func getSnapshot(in context: Context, completion: @escaping (MonitorEntry) -> Void) {
    completion(MonitorEntry(date: Date(), sites: Self.load() ?? Self.sample))
  }

  func getTimeline(in context: Context, completion: @escaping (Timeline<MonitorEntry>) -> Void) {
    let entry = MonitorEntry(date: Date(), sites: Self.load() ?? [])
    let next = Calendar.current.date(byAdding: .minute, value: 15, to: Date()) ?? Date()
    completion(Timeline(entries: [entry], policy: .after(next)))
  }

  static func load() -> [SiteEntry]? {
    guard
      let defaults = UserDefaults(suiteName: APP_GROUP),
      let raw = defaults.string(forKey: STORAGE_KEY),
      let data = raw.data(using: .utf8)
    else { return nil }
    return try? JSONDecoder().decode([SiteEntry].self, from: data)
  }

  static let sample: [SiteEntry] = [
    SiteEntry(name: "Mon site", url: "https://exemple.fr", status: "online", uptime: 99.9, responseMs: 120),
    SiteEntry(name: "Boutique", url: "https://shop.exemple.fr", status: "online", uptime: 99.2, responseMs: 210),
    SiteEntry(name: "API", url: "https://api.exemple.fr", status: "offline", uptime: 87.0, responseMs: nil),
  ]
}

// ── Helpers d'affichage ────────────────────────────────────────────────────────

func statusColor(_ status: String) -> Color {
  switch status {
  case "online": return Color(red: 0.06, green: 0.72, blue: 0.51)   // #10B981
  case "offline": return Color(red: 0.94, green: 0.27, blue: 0.27)  // #EF4444
  default: return Color(red: 0.58, green: 0.64, blue: 0.72)         // #94A3B8
  }
}

func statusLabel(_ status: String) -> String {
  switch status {
  case "online": return "En ligne"
  case "offline": return "Hors ligne"
  default: return "En attente"
  }
}

/// "https://www.exemple.fr/page" → "exemple.fr" (lisible dans un petit espace).
func hostOnly(_ url: String) -> String {
  var s = url
  for prefix in ["https://", "http://"] where s.hasPrefix(prefix) {
    s.removeFirst(prefix.count)
  }
  if let slash = s.firstIndex(of: "/") { s = String(s[..<slash]) }
  if s.hasPrefix("www.") { s.removeFirst(4) }
  return s
}

/// "100%" net plutôt que "100.0%" (qui passait à la ligne), sinon 1 décimale.
func uptimeText(_ uptime: Double?) -> String {
  guard let u = uptime else { return "—" }
  return u >= 99.95 ? "100%" : String(format: "%.1f%%", u)
}

// ── En-tête commun ─────────────────────────────────────────────────────────────

struct WidgetHeader: View {
  var body: some View {
    HStack(spacing: 4) {
      Image(systemName: "shield.lefthalf.filled")
        .font(.system(size: 10, weight: .bold))
        .foregroundColor(Color(red: 0.15, green: 0.39, blue: 0.92))
      Text("SecureBzh")
        .font(.system(size: 10, weight: .bold))
        .foregroundColor(.secondary)
      Spacer()
    }
  }
}

// ── Petit widget : UN site, mis en valeur ─────────────────────────────────────

struct SmallSiteView: View {
  let site: SiteEntry

  var body: some View {
    VStack(alignment: .leading, spacing: 0) {
      WidgetHeader()

      Spacer(minLength: 4)

      // Nom du site en clair (jamais "Yo…")
      Text(site.name.isEmpty ? hostOnly(site.url) : site.name)
        .font(.system(size: 16, weight: .bold))
        .lineLimit(1)
        .minimumScaleFactor(0.75)

      // Statut avec sa couleur
      HStack(spacing: 5) {
        Circle()
          .fill(statusColor(site.status))
          .frame(width: 8, height: 8)
        Text(statusLabel(site.status))
          .font(.system(size: 12, weight: .semibold))
          .foregroundColor(statusColor(site.status))
      }
      .padding(.top, 3)

      Spacer(minLength: 4)

      // Disponibilité en GRAND, sur une seule ligne
      Text(uptimeText(site.uptime))
        .font(.system(size: 30, weight: .heavy, design: .rounded))
        .lineLimit(1)
        .minimumScaleFactor(0.6)

      HStack(spacing: 4) {
        Text("Disponibilité")
          .font(.system(size: 9, weight: .semibold))
          .foregroundColor(.secondary)
          .textCase(.uppercase)
        Spacer()
        if let ms = site.responseMs {
          Text("\(ms) ms")
            .font(.system(size: 10, weight: .semibold))
            .foregroundColor(.secondary)
        }
      }
    }
  }
}

// ── Ligne compacte pour les widgets moyen/grand ───────────────────────────────

struct SiteRow: View {
  let site: SiteEntry

  var body: some View {
    HStack(spacing: 10) {
      Circle()
        .fill(statusColor(site.status))
        .frame(width: 9, height: 9)

      VStack(alignment: .leading, spacing: 2) {
        Text(site.name.isEmpty ? hostOnly(site.url) : site.name)
          .font(.system(size: 13, weight: .semibold))
          .lineLimit(1)
        Text(hostOnly(site.url))
          .font(.system(size: 10))
          .foregroundColor(.secondary)
          .lineLimit(1)
      }

      Spacer(minLength: 8)

      VStack(alignment: .trailing, spacing: 2) {
        Text(uptimeText(site.uptime))
          .font(.system(size: 14, weight: .bold, design: .rounded))
          .foregroundColor(statusColor(site.status))
          .lineLimit(1)
          .minimumScaleFactor(0.7)
        if let ms = site.responseMs {
          Text("\(ms) ms")
            .font(.system(size: 9))
            .foregroundColor(.secondary)
        }
      }
    }
  }
}

// ── Vue principale : layout adapté à chaque taille ────────────────────────────

struct WidgetView: View {
  @Environment(\.widgetFamily) var family
  var entry: Provider.Entry

  // Petit = 1 site, Moyen = 2, Grand = 3.
  var maxCount: Int {
    switch family {
    case .systemSmall: return 1
    case .systemMedium: return 2
    default: return 3
    }
  }

  var body: some View {
    let items = Array(entry.sites.prefix(maxCount))

    Group {
      if items.isEmpty {
        VStack(alignment: .leading, spacing: 6) {
          WidgetHeader()
          Spacer()
          Text("Aucun site épinglé")
            .font(.system(size: 13, weight: .semibold))
          Text("Touchez l'étoile ☆ d'un site dans l'app.")
            .font(.system(size: 11))
            .foregroundColor(.secondary)
          Spacer()
        }
      } else if family == .systemSmall, let site = items.first {
        // Petit widget : mise en page dédiée, un seul site bien lisible.
        SmallSiteView(site: site)
      } else {
        // Moyen / grand : lignes espacées régulièrement sur toute la hauteur.
        VStack(alignment: .leading, spacing: 0) {
          WidgetHeader()
          Spacer(minLength: 6)
          VStack(spacing: 12) {
            ForEach(items) { site in
              SiteRow(site: site)
            }
          }
          Spacer(minLength: 2)
        }
      }
    }
    .padding(14)
    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
  }
}

// ── Déclaration du widget ──────────────────────────────────────────────────────

struct SecureBzhWidget: Widget {
  let kind = "SecureBzhWidget"

  var body: some WidgetConfiguration {
    StaticConfiguration(kind: kind, provider: Provider()) { entry in
      if #available(iOS 17.0, *) {
        WidgetView(entry: entry)
          .containerBackground(for: .widget) {
            Color(.systemBackground)
          }
      } else {
        WidgetView(entry: entry)
          .background(Color(.systemBackground))
      }
    }
    .configurationDisplayName("Surveillance SecureBzh")
    .description("Statut de vos sites épinglés en un coup d'œil.")
    .supportedFamilies([.systemSmall, .systemMedium, .systemLarge])
  }
}

@main
struct SecureBzhWidgetBundle: WidgetBundle {
  var body: some Widget {
    SecureBzhWidget()
  }
}
