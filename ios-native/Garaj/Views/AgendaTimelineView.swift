import SwiftUI

/// Agendă → Cronologie (look A8, owner, 29 Dec 2026): the day as one thread. Each booking hangs on it at its hour with
/// the car's logo, now is an orange line between them, and the time with no booking at all is a "Liber" row that books it.
struct AgendaTimelineView<Menu: View, Leading: View, Trailing: View>: View {
    @Environment(AppStore.self) private var store
    @Binding var day: String
    let open: (String) -> Void // a booking's id
    let book: (String) -> Void // start instant
    @ViewBuilder let menu: (Appointment) -> Menu
    @ViewBuilder let leading: (Appointment) -> Leading
    @ViewBuilder let trailing: (Appointment) -> Trailing

    private enum Row: Identifiable {
        case booking(Appointment), free(start: Int, end: Int), now(Int)
        var id: String {
            switch self {
            case .booking(let a): a.id
            case .free(let start, _): "free-\(start)"
            case .now: "now"
            }
        }
    }

    var body: some View {
        VStack(spacing: 0) {
            WeekStrip(day: $day)
            TimelineView(.everyMinute) { context in
                let rows = rows(now: Dates.instant(context.date))
                let hasBookings = rows.contains { if case .booking = $0 { true } else { false } }
                ScrollViewReader { proxy in
                    List {
                        if !hasBookings {
                            Text(isOpen ? "Nicio programare în ziua asta." : "Închis. Nicio programare.")
                                .font(.subheadline).foregroundStyle(.secondary)
                                .frame(maxWidth: .infinity, alignment: .center)
                                .padding(.vertical, 16)
                                .threadRow()
                        }
                        ForEach(rows) { row in
                            switch row {
                            case .booking(let a):
                                Button { open(a.id) } label: {
                                    TimelineBooking(appointment: a, customer: store.get(Customer.self, a.customerId),
                                                    vehicle: store.get(Vehicle.self, a.vehicleId), staff: store.get(Staff.self, a.staffId))
                                }
                                .buttonStyle(.plain)
                                .contextMenu { menu(a) }
                                .swipeActions(edge: .leading) { leading(a) }
                                .swipeActions(edge: .trailing) { trailing(a) }
                                .threadRow()
                            case .free(let start, let end):
                                Button { book(CalendarGeometry.atMinute(day, start)) } label: { TimelineFree(start: start, end: end) }
                                    .buttonStyle(.plain)
                                    .threadRow()
                            case .now(let minute):
                                TimelineNow(minute: minute).threadRow()
                            }
                        }
                    }
                    .listStyle(.plain)
                    .environment(\.defaultMinListRowHeight, 0)
                    .scrollContentBackground(.hidden)
                    .contentMargins(.bottom, 24, for: .scrollContent)
                    .onAppear { showNow(proxy, rows) }
                    .onChange(of: day) { showNow(proxy, self.rows(now: Dates.instant())) }
                }
            }
        }
        .background(Color.groupedBackground)
    }

    /// The shop works on this day of the week.
    private var isOpen: Bool {
        let days = store.settings["hours"]?["days"]?.array?.compactMap { $0.number.map(Int.init) } ?? [1, 2, 3, 4, 5, 6]
        guard let date = Dates.parseDate(day) else { return true }
        return days.contains(Dates.calendar.component(.weekday, from: date) - 1)
    }

    private func rows(now: String) -> [Row] {
        let bookings = store.all(Appointment.self).filter { $0.status != "cancelled" && Dates.dayOfInstant($0.start) == day }
            .sorted { ($0.start, $0.end, $0.id) < ($1.start, $1.end, $1.id) }
        let today = Dates.dayOfInstant(now) ?? Dates.today()
        let minute = CalendarGeometry.minuteOfDay(now)
        var timed: [(at: Int, row: Row)] = bookings.map { (CalendarGeometry.minuteOfDay($0.start), .booking($0)) }
        if isOpen && day >= today {
            // A no-show left its time free.
            let busy = bookings.filter { $0.status != "no_show" }.map { a in
                (start: CalendarGeometry.minuteOfDay(a.start),
                 end: Dates.dayOfInstant(a.end) == day ? CalendarGeometry.minuteOfDay(a.end) : 24 * 60)
            }
            let shop = store.shop
            let gaps = CalendarGeometry.freeGaps(open: CalendarGeometry.toMinutes(shop.hoursOpen), close: CalendarGeometry.toMinutes(shop.hoursClose),
                                                 busy: busy, from: day == today ? minute : 0)
            timed += gaps.map { ($0.start, .free(start: $0.start, end: $0.end)) }
        }
        // At the same minute the booking comes first (it can only be a no-show whose time is free again).
        var rows = timed.enumerated().sorted { ($0.element.at, $0.offset) < ($1.element.at, $1.offset) }.map(\.element)
        if day == today {
            rows.insert((minute, .now(minute)), at: rows.firstIndex { $0.at > minute } ?? rows.count)
        }
        return rows.map(\.row)
    }

    /// Today opens with the row before now on top, so what just started is still in sight.
    private func showNow(_ proxy: ScrollViewProxy, _ rows: [Row]) {
        guard let i = rows.firstIndex(where: { $0.id == "now" }), i > 1 else { return }
        proxy.scrollTo(rows[i - 1].id, anchor: .top)
    }
}

// MARK: - Rows

private enum Thread {
    static let tile: CGFloat = 40
    static let gap: CGFloat = 10
}

private extension View {
    func threadRow() -> some View {
        listRowBackground(Color.clear).listRowSeparator(.hidden)
            .listRowInsets(EdgeInsets(top: 0, leading: 16, bottom: 0, trailing: 16))
    }
}

/// The hour, a mark on the thread, and what is there.
private struct ThreadRow<Mark: View, Content: View>: View {
    let time: String
    @ViewBuilder let mark: Mark
    @ViewBuilder let content: Content
    @ScaledMetric(relativeTo: .subheadline) private var timeWidth: CGFloat = 44

    var body: some View {
        HStack(alignment: .top, spacing: Thread.gap) {
            Text(time).font(.subheadline.weight(.semibold)).monospacedDigit().lineLimit(1).minimumScaleFactor(0.7)
                .frame(width: timeWidth, height: Thread.tile, alignment: .leading)
            mark.frame(width: Thread.tile, height: Thread.tile)
            content.frame(maxWidth: .infinity, alignment: .leading).padding(.bottom, 10)
        }
        .background(alignment: .leading) {
            Rectangle().fill(Color(.separator)).frame(width: 2)
                .padding(.leading, timeWidth + Thread.gap + Thread.tile / 2 - 1)
        }
        .contentShape(.rect)
    }
}

private struct TimelineBooking: View {
    @Environment(\.colorScheme) private var scheme
    let appointment: Appointment
    let customer: Customer?
    let vehicle: Vehicle?
    let staff: Staff?

    var body: some View {
        let over = appointment.status == "no_show" || appointment.status == "done"
        ThreadRow(time: Dates.timeOfInstant(appointment.start)) {
            MakeTile(make: vehicle?.make ?? "", size: Thread.tile)
        } content: {
            VStack(alignment: .leading, spacing: 3) {
                Text(customer?.name ?? "Client necunoscut").font(.headline).lineLimit(1)
                Text([vehicle?.title, appointment.title].compactMap { $0 }.filter { !$0.isEmpty }.joined(separator: " · "))
                    .font(.subheadline).foregroundStyle(.secondary).lineLimit(2)
                // The mechanic goes first when there is no room, then the end.
                ViewThatFits(in: .horizontal) {
                    status(staff: true, end: true)
                    status(staff: false, end: true)
                    status(staff: false, end: false)
                }
                .font(.footnote)
                .padding(.top, 1)
            }
            .padding(14)
            .background(Color(.secondarySystemGroupedBackground), in: .rect(cornerRadius: 20))
            .opacity(over ? 0.6 : 1)
        }
        .accessibilityElement(children: .combine)
    }

    private func status(staff showStaff: Bool, end: Bool) -> some View {
        let style = AppointmentRules.style(appointment.status)
        return HStack(spacing: 6) {
            Text(appointment.status == "scheduled" ? "De confirmat" : style.label).fontWeight(.semibold)
                .foregroundStyle(scheme == .dark ? style.color : style.color.mix(with: .black, by: 0.4)) // yellow and green read on white
            if showStaff, let name = staff?.name.split(separator: " ").first { Text("· \(name)").foregroundStyle(.secondary) }
            Spacer(minLength: 4)
            if end { Text("până la \(Dates.timeOfInstant(appointment.end))").foregroundStyle(.secondary).monospacedDigit() }
        }
        .lineLimit(1)
    }
}

private struct TimelineFree: View {
    let start: Int
    let end: Int

    var body: some View {
        ThreadRow(time: Self.clock(start)) {
            Circle().fill(Color.groupedBackground).strokeBorder(Color.secondary, lineWidth: 2).frame(width: 12, height: 12)
        } content: {
            HStack {
                Text("Liber \(Self.length(end - start))").font(.subheadline.weight(.medium))
                Spacer()
                Image(systemName: "plus").font(.subheadline.weight(.semibold))
            }
            .foregroundStyle(.secondary)
            .padding(.horizontal, 14)
            .frame(minHeight: 44)
            .overlay { Capsule().strokeBorder(Color(.separator), style: StrokeStyle(lineWidth: 1.5, dash: [4, 3])) }
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("Liber de la \(Self.clock(start)) la \(Self.clock(end))")
        .accessibilityHint("Adaugă o programare")
    }

    static func clock(_ m: Int) -> String { String(format: "%02d:%02d", m / 60, m % 60) }
    static func length(_ m: Int) -> String { m < 60 ? "\(m) min" : m % 60 == 0 ? "\(m / 60) h" : "\(m / 60) h \(m % 60) min" }
}

private struct TimelineNow: View {
    let minute: Int

    var body: some View {
        HStack(spacing: 0) {
            Text(TimelineFree.clock(minute)).font(.footnote.weight(.bold)).monospacedDigit().foregroundStyle(.black)
                .padding(.horizontal, 8).padding(.vertical, 3)
                .background(Color.accentColor, in: .capsule)
            Rectangle().fill(Color.accentColor).frame(height: 2)
        }
        .padding(.bottom, 10)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("Acum, \(TimelineFree.clock(minute))")
    }
}
