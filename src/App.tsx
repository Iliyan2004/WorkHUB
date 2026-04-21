import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react'
import { fetchCloudState, isCloudSyncConfigured, saveCloudState } from './lib/cloudSync'

type View = 'dashboard' | 'calendar'

type Task = {
  title: string
  group: string
  due: string
}

type Message = {
  title: string
  time: string
}

type Event = {
  id: number
  day: number
  time: string
  title: string
  tone: 'violet' | 'blue' | 'pink'
}

type CalendarChipTone = 'green' | 'blue' | 'red' | 'slate'

type EventFormData = {
  title: string
  description: string
  day: number
  startTime: string
  endTime: string
  category: string
}

type PersistedState = {
  tasks: Task[]
  messages: Message[]
  events: Event[]
}

const initialTasks: Task[] = []
const initialMessages: Message[] = []
const initialEvents: Event[] = []

const STORAGE_KEYS = {
  tasks: 'workhub.tasks',
  messages: 'workhub.messages',
  events: 'workhub.events',
}

function App() {
  const [view, setView] = useState<View>('dashboard')
  const [isEventModalOpen, setIsEventModalOpen] = useState(false)
  const [selectedEvent, setSelectedEvent] = useState<Event | null>(null)
  const [tasks, setTasks] = useState<Task[]>(() => readStorage(STORAGE_KEYS.tasks, initialTasks))
  const [messages, setMessages] = useState<Message[]>(() => readStorage(STORAGE_KEYS.messages, initialMessages))
  const [events, setEvents] = useState<Event[]>(() => readStorage(STORAGE_KEYS.events, initialEvents))
  const [hasHydratedCloud, setHasHydratedCloud] = useState(false)
  const today = useMemo(() => new Date(), [])
  const [displayedMonth, setDisplayedMonth] = useState(() => new Date(today.getFullYear(), today.getMonth(), 1))
  const [selectedDay, setSelectedDay] = useState(() => today.getDate())

  const currentDay = today.getDate()
  const weekdayLabel = today.toLocaleDateString('en-US', { weekday: 'long' })
  const monthYearLabel = today.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })
  const monthHeadingLabel = displayedMonth.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })
  const selectedDate = new Date(displayedMonth.getFullYear(), displayedMonth.getMonth(), selectedDay)
  const calendarCells = useMemo(() => buildCalendarCells(displayedMonth), [displayedMonth])

  const todaysEvents = useMemo(() => events.filter((event) => event.day === currentDay), [events, currentDay])
  const selectedDayEvents = useMemo(() => events.filter((event) => event.day === selectedDay), [events, selectedDay])

  useEffect(() => {
    let isCancelled = false

    const hydrateCloudState = async () => {
      if (!isCloudSyncConfigured()) {
        setHasHydratedCloud(true)
        return
      }

      try {
        const cloudState = await fetchCloudState<PersistedState>()
        if (isCancelled || !cloudState) {
          return
        }

        setTasks(Array.isArray(cloudState.tasks) ? cloudState.tasks : initialTasks)
        setMessages(Array.isArray(cloudState.messages) ? cloudState.messages : initialMessages)
        setEvents(Array.isArray(cloudState.events) ? cloudState.events : initialEvents)
      } catch {
        // Keep local data if cloud pull fails.
      } finally {
        if (!isCancelled) {
          setHasHydratedCloud(true)
        }
      }
    }

    void hydrateCloudState()

    return () => {
      isCancelled = true
    }
  }, [])

  const handleDeleteEvent = (eventId: number) => {
    setEvents((current) => current.filter((event) => event.id !== eventId))
    setSelectedEvent((current) => (current?.id === eventId ? null : current))
  }

  useEffect(() => {
    writeStorage(STORAGE_KEYS.events, events)
  }, [events])

  useEffect(() => {
    writeStorage(STORAGE_KEYS.tasks, tasks)
  }, [tasks])

  useEffect(() => {
    writeStorage(STORAGE_KEYS.messages, messages)
  }, [messages])

  useEffect(() => {
    if (!hasHydratedCloud || !isCloudSyncConfigured()) {
      return
    }

    const payload: PersistedState = {
      tasks,
      messages,
      events,
    }

    void saveCloudState(payload)
  }, [hasHydratedCloud, tasks, messages, events])

  const handleCreateEvent = (formData: EventFormData) => {
    setEvents((current) => {
      const createdEvent: Event = {
        id: getNextEventId(current),
        day: formData.day,
        time: `${formData.startTime} to ${formData.endTime}`,
        title: formData.title.trim(),
        tone: mapCategoryToEventTone(formData.category),
      }

      return [...current, createdEvent]
    })

    setIsEventModalOpen(false)
  }

  const handleChangeMonth = (offset: number) => {
    setDisplayedMonth((current) => {
      const nextMonth = new Date(current.getFullYear(), current.getMonth() + offset, 1)
      setSelectedDay((day) => Math.min(day, getDaysInMonth(nextMonth)))
      return nextMonth
    })
  }

  const handleGoToToday = () => {
    setDisplayedMonth(new Date(today.getFullYear(), today.getMonth(), 1))
    setSelectedDay(today.getDate())
  }

  const handleSelectCalendarDate = (date: Date) => {
    if (date.getMonth() !== displayedMonth.getMonth() || date.getFullYear() !== displayedMonth.getFullYear()) {
      setDisplayedMonth(new Date(date.getFullYear(), date.getMonth(), 1))
    }

    setSelectedDay(date.getDate())
  }

  return (
    <div className="app-shell">
      <main className="app-frame">
        <TopRibbon active={view} onChangeView={setView} />

        {view === 'dashboard' ? (
          <DashboardPage
            events={todaysEvents}
            tasks={tasks}
            messages={messages}
            currentDay={currentDay}
            weekdayLabel={weekdayLabel}
            monthYearLabel={monthYearLabel}
            onOpenEvent={() => setIsEventModalOpen(true)}
          />
        ) : (
          <CalendarPage
            today={today}
            selectedDate={selectedDate}
            monthHeadingLabel={monthHeadingLabel}
            events={selectedDayEvents}
            monthEvents={events}
            calendarCells={calendarCells}
            onOpenEvent={() => setIsEventModalOpen(true)}
            onOpenEventDetails={(event) => setSelectedEvent(event)}
            onDeleteEvent={handleDeleteEvent}
            onSelectCalendarDate={handleSelectCalendarDate}
            onPreviousMonth={() => handleChangeMonth(-1)}
            onNextMonth={() => handleChangeMonth(1)}
            onGoToToday={handleGoToToday}
          />
        )}
      </main>

      {isEventModalOpen ? (
        <CreateEventModal currentDay={currentDay} onClose={() => setIsEventModalOpen(false)} onCreate={handleCreateEvent} />
      ) : null}

      {selectedEvent ? <EventDetailsModal event={selectedEvent} onClose={() => setSelectedEvent(null)} onDelete={handleDeleteEvent} /> : null}
    </div>
  )
}

function TopRibbon({ active, onChangeView }: { active: View; onChangeView: (view: View) => void }) {
  return (
    <header className="top-ribbon" aria-label="Primary navigation">
      <TopNavButton label="Tasks" color="rose" onClick={() => onChangeView('dashboard')}>
        <TasksListIcon />
      </TopNavButton>
      <TopNavButton label="Messages" color="green" onClick={() => onChangeView('dashboard')}>
        <SendIcon />
      </TopNavButton>
      <TopNavButton label="Iliyan Hirani" color="navy" size="large" onClick={() => onChangeView('dashboard')}>
        <span className="profile-initials">IH</span>
      </TopNavButton>
      <TopNavButton label="Calendar" color="lavender" active={active === 'calendar'} onClick={() => onChangeView('calendar')}>
        <CalendarIcon />
      </TopNavButton>
      <TopNavButton label="Team" color="blue" onClick={() => onChangeView('dashboard')}>
        <TeamIcon />
      </TopNavButton>
    </header>
  )
}

function TopNavButton({
  label,
  color,
  size = 'default',
  active,
  onClick,
  children,
}: {
  label: string
  color: 'rose' | 'green' | 'navy' | 'lavender' | 'blue'
  size?: 'default' | 'large'
  active?: boolean
  onClick: () => void
  children: ReactNode
}) {
  return (
    <button className={size === 'large' ? 'top-bubble top-bubble--large' : 'top-bubble'} type="button" onClick={onClick}>
      <span className={active ? `top-bubble__icon top-bubble__icon--${color} is-active` : `top-bubble__icon top-bubble__icon--${color}`}>
        {children}
      </span>
      <span className={active ? 'top-bubble__label is-active' : 'top-bubble__label'}>{label}</span>
    </button>
  )
}

function DashboardPage({
  events,
  tasks,
  messages,
  currentDay,
  weekdayLabel,
  monthYearLabel,
  onOpenEvent,
}: {
  events: Event[]
  tasks: Task[]
  messages: Message[]
  currentDay: number
  weekdayLabel: string
  monthYearLabel: string
  onOpenEvent: () => void
}) {
  const overdueCount = 0
  const hasOverdueTasks = overdueCount > 0

  return (
    <section className="screen screen--dashboard" aria-label="WorkHub dashboard">
      <div className="dashboard-layout">
        <div className="dashboard-head dashboard-head--left">
          <div className="date-hero">
            <p className="date-hero__number">{currentDay}</p>
            <div className="date-hero__meta">
              <p>{weekdayLabel}</p>
              <p>{monthYearLabel}</p>
            </div>
          </div>
        </div>

        <div className="dashboard-head dashboard-head--center">
          <div className="dashboard-title-wrap">
            <p className="dashboard-kicker">Iliyan Hirani&apos;s</p>
            <h1>WorkHUB</h1>
            <div className={hasOverdueTasks ? 'overdue-strip' : 'overdue-strip is-clear'} aria-hidden="true">
              <span />
              {hasOverdueTasks ? <span /> : null}
            </div>
            <button className={hasOverdueTasks ? 'overdue-pill' : 'overdue-pill is-clear'} type="button">
              <WarningIcon />
              <span>{overdueCount} tasks overdue</span>
            </button>
          </div>
        </div>

        <div className="dashboard-head dashboard-head--right">
          <div className="column-heading">
            <h2>Messages</h2>
            <p>{messages.length} unread</p>
          </div>
        </div>

        <section className="card card--events dashboard-card dashboard-card--left">
          <div className="card__header">
            <h2>Today</h2>
            <p>{events.length} Events</p>
          </div>

          <div className="events-stack">
            {events.length > 0 ? (
              events.map((event) => <EventCard key={event.id} event={event} />)
            ) : (
              <EmptyState text="No events yet. Create your first event." />
            )}
          </div>

          <button className="event-button" type="button" onClick={onOpenEvent}>
            Add event
            <span aria-hidden="true">+</span>
          </button>
        </section>

        <section className="card card--tasks dashboard-card dashboard-card--center" aria-label="WorkHub overview">
          <div className="tasks-card__header">
            <h2>Total Tasks</h2>
            <span className="count-badge">{tasks.length}</span>
          </div>

          <div className="tasks-stack">
            {tasks.length > 0 ? tasks.map((task) => <TaskRow key={task.title} task={task} />) : <EmptyState text="No tasks yet." />}
          </div>
        </section>

        <section className="card card--messages dashboard-card dashboard-card--right">
          {messages.length > 0 ? (
            messages.map((message) => <MessageCard key={message.title + message.time} message={message} />)
          ) : (
            <EmptyState text="No messages yet." />
          )}
        </section>
      </div>
    </section>
  )
}

function CalendarPage({
  today,
  selectedDate,
  monthHeadingLabel,
  events,
  monthEvents,
  calendarCells,
  onOpenEvent,
  onOpenEventDetails,
  onDeleteEvent,
  onSelectCalendarDate,
  onPreviousMonth,
  onNextMonth,
  onGoToToday,
}: {
  today: Date
  selectedDate: Date
  monthHeadingLabel: string
  events: Event[]
  monthEvents: Event[]
  calendarCells: Date[]
  onOpenEvent: () => void
  onOpenEventDetails: (event: Event) => void
  onDeleteEvent: (eventId: number) => void
  onSelectCalendarDate: (date: Date) => void
  onPreviousMonth: () => void
  onNextMonth: () => void
  onGoToToday: () => void
}) {
  return (
    <section className="screen screen--calendar" aria-label="WorkHub calendar">
      <div className="calendar-grid-layout">
        <section className="card month-card">
          <div className="month-card__header">
            <h2>{monthHeadingLabel}</h2>

            <div className="month-card__toolbar">
              <IconButton ariaLabel="Previous month" onClick={onPreviousMonth}>
                <ChevronLeftIcon />
              </IconButton>
              <button className="today-button" type="button" onClick={onGoToToday}>
                Today
              </button>
              <IconButton ariaLabel="Next month" onClick={onNextMonth}>
                <ChevronRightIcon />
              </IconButton>
            </div>
          </div>

          <div className="week-row" aria-hidden="true">
            {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((day) => (
              <span key={day}>{day}</span>
            ))}
          </div>

          <div className="month-grid">
            {calendarCells.map((date) => {
              const day = date.getDate()
              const dayEvents = monthEvents.filter((item) => item.day === day)
              const isSelected = isSameDay(date, selectedDate)
              const isMuted = date.getMonth() !== selectedDate.getMonth()
              const isToday = isSameDay(date, today)

              return (
                <div
                  key={date.toISOString()}
                  className={isSelected ? 'day-cell is-selected' : isMuted ? 'day-cell is-muted' : 'day-cell'}
                  role="button"
                  tabIndex={0}
                  onClick={() => onSelectCalendarDate(date)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' || event.key === ' ') {
                      event.preventDefault()
                      onSelectCalendarDate(date)
                    }
                  }}
                >
                  <div className={isToday ? 'day-number is-current' : 'day-number'}>{day}</div>
                  {dayEvents.length > 0 ? (
                    <div className="day-events">
                      {dayEvents.slice(0, isSelected ? 3 : 2).map((event) => (
                        <button
                          key={event.id}
                          type="button"
                          className={`event-chip event-chip--${mapEventToneToChipTone(event.tone)} event-chip--button`}
                          onClick={() => onOpenEventDetails(event)}
                        >
                          {event.title}
                        </button>
                      ))}
                    </div>
                  ) : null}
                </div>
              )
            })}
          </div>
        </section>

        <aside className="card agenda-card">
          <div className="agenda-card__header">
            <div className="agenda-card__date">{selectedDate.getDate()}</div>
            <div>
              <h2>Agenda</h2>
              <p>{events.length} events</p>
            </div>
          </div>

          <div className="agenda-stack">
            {events.length > 0 ? (
              events.map((event) => <EventCard key={event.id} event={event} agenda onDelete={() => onDeleteEvent(event.id)} onOpen={() => onOpenEventDetails(event)} />)
            ) : (
              <EmptyState text="No events yet." />
            )}
          </div>

          <button className="agenda-create-button" type="button" onClick={onOpenEvent}>
            Add an event!
          </button>
        </aside>
      </div>
    </section>
  )
}

function TaskRow({ task }: { task: Task }) {
  return (
    <div className="task-row">
      <button className="task-row__check" type="button" aria-label={`Mark ${task.title} complete`} />
      <div className="task-row__text">
        <p className="task-row__title">{task.title}</p>
        <p className="task-row__group">{task.group}</p>
      </div>
      <div className="task-row__due">
        <CalendarMiniIcon />
        <span>{task.due}</span>
      </div>
    </div>
  )
}

function MessageCard({ message }: { message: Message }) {
  return (
    <div className="message-card">
      <div className="message-card__icon message-card__icon--blue">👤</div>
      <div className="message-card__text">
        <p className="message-card__title">{message.title}</p>
        <p className="message-card__time">{message.time}</p>
      </div>
      <button className="trash-button" type="button" aria-label={`Delete ${message.title}`}>
        <TrashIcon />
      </button>
    </div>
  )
}

function EventCard({
  event,
  agenda = false,
  onDelete,
  onOpen,
}: {
  event: Event
  agenda?: boolean
  onDelete?: () => void
  onOpen?: () => void
}) {
  return (
    <div className={agenda ? `agenda-event agenda-event--${event.tone}` : `today-event today-event--${event.tone}`} onClick={onOpen} role={onOpen ? 'button' : undefined} tabIndex={onOpen ? 0 : undefined}>
      <div className={`event-mark event-mark--${event.tone}`} />
      <div className="event-copy">
        <p className="event-copy__time">{event.time}</p>
        <p className="event-copy__title">{event.title}</p>
      </div>
      {agenda && onDelete ? (
        <button
          className="agenda-event__delete"
          type="button"
          aria-label={`Delete ${event.title}`}
          onClick={(eventClick) => {
            eventClick.stopPropagation()
            onDelete()
          }}
        >
          <TrashIcon />
        </button>
      ) : null}
    </div>
  )
}

function EventDetailsModal({
  event,
  onClose,
  onDelete,
}: {
  event: Event
  onClose: () => void
  onDelete: (eventId: number) => void
}) {
  return (
    <div className="modal-backdrop" role="presentation" onClick={onClose}>
      <div className="modal-card event-details-card" role="dialog" aria-modal="true" aria-labelledby="event-details-title" onClick={(eventClick) => eventClick.stopPropagation()}>
        <div className="modal-card__header">
          <h2 id="event-details-title">Event</h2>
          <button className="modal-close" type="button" onClick={onClose} aria-label="Close dialog">
            <CloseIcon />
          </button>
        </div>

        <div className={`event-details event-details--${event.tone}`}>
          <p className="event-details__time">{event.time}</p>
          <h3 className="event-details__title">{event.title}</h3>
          <p className="event-details__day">Day {event.day}</p>
        </div>

        <div className="modal-actions modal-actions--single">
          <button type="button" className="secondary-button secondary-button--danger" onClick={() => onDelete(event.id)}>
            Delete event
          </button>
        </div>
      </div>
    </div>
  )
}

function EmptyState({ text }: { text: string }) {
  return <p className="empty-state">{text}</p>
}

function CreateEventModal({
  currentDay,
  onClose,
  onCreate,
}: {
  currentDay: number
  onClose: () => void
  onCreate: (formData: EventFormData) => void
}) {
  const [formData, setFormData] = useState<EventFormData>({
    title: '',
    description: '',
    day: currentDay,
    startTime: '3PM',
    endTime: '4PM',
    category: 'General',
  })
  const [titleError, setTitleError] = useState('')

  const updateField = <K extends keyof EventFormData>(key: K, value: EventFormData[K]) => {
    setFormData((current) => ({ ...current, [key]: value }))
    if (key === 'title' && titleError) {
      setTitleError('')
    }
  }

  const moveDay = (delta: 1 | -1) => {
    const nextDay = formData.day + delta
    if (nextDay < 1 || nextDay > 31) {
      return
    }

    updateField('day', nextDay)
  }

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!formData.title.trim()) {
      setTitleError('Event title is required')
      return
    }

    onCreate(formData)
  }

  return (
    <div className="modal-backdrop" role="presentation" onClick={onClose}>
      <div className="modal-card" role="dialog" aria-modal="true" aria-labelledby="new-event-title" onClick={(event) => event.stopPropagation()}>
        <div className="modal-card__header">
          <h2 id="new-event-title">New Event</h2>
          <button className="modal-close" type="button" onClick={onClose} aria-label="Close dialog">
            <CloseIcon />
          </button>
        </div>

        <form className="event-form" onSubmit={handleSubmit}>
          <label className="field field--title">
            <span>Event Title</span>
            <input
              type="text"
              placeholder="Event Title"
              value={formData.title}
              onChange={(event) => updateField('title', event.target.value)}
              className={titleError ? 'input-error' : ''}
            />
            {titleError ? <em className="field-error">{titleError}</em> : null}
          </label>

          <label className="field field--description">
            <span>Event Description</span>
            <input
              type="text"
              placeholder="Event Description"
              value={formData.description}
              onChange={(event) => updateField('description', event.target.value)}
            />
          </label>

          <div className="event-grid">
            <div className="field field--date">
              <span>Date</span>
              <div className="date-control">
                <button type="button" className="date-control__arrow" aria-label="Increase date" onClick={() => moveDay(1)}>
                  <ChevronUpIcon />
                </button>
                <div className="date-control__value">{formData.day}</div>
                <button type="button" className="date-control__arrow" aria-label="Decrease date" onClick={() => moveDay(-1)}>
                  <ChevronDownIcon />
                </button>
              </div>
            </div>

            <label className="field">
              <span>Start Time</span>
              <div className="select-control">
                <select value={formData.startTime} onChange={(event) => updateField('startTime', event.target.value)}>
                  {timeOptions.map((timeOption) => (
                    <option key={timeOption} value={timeOption}>
                      {timeOption}
                    </option>
                  ))}
                </select>
                <ChevronUpDownIcon />
              </div>
            </label>

            <label className="field">
              <span>End Time</span>
              <div className="select-control">
                <select value={formData.endTime} onChange={(event) => updateField('endTime', event.target.value)}>
                  {timeOptions.map((timeOption) => (
                    <option key={timeOption} value={timeOption}>
                      {timeOption}
                    </option>
                  ))}
                </select>
                <ChevronUpDownIcon />
              </div>
            </label>

            <label className="field field--category">
              <span>Category</span>
              <div className="select-control">
                <select value={formData.category} onChange={(event) => updateField('category', event.target.value)}>
                  {categoryOptions.map((categoryOption) => (
                    <option key={categoryOption} value={categoryOption}>
                      {categoryOption}
                    </option>
                  ))}
                </select>
                <ChevronDownIcon />
              </div>
            </label>

            <div className="toolbox-button" aria-hidden="true">
              <span className="toolbox-button__icon">🧰</span>
              <ChevronDownIcon />
            </div>
          </div>

          <div className="modal-actions">
            <button type="button" className="secondary-button" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="primary-button">
              Create Task
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

function IconButton({ children, ariaLabel, onClick }: { children: ReactNode; ariaLabel: string; onClick?: () => void }) {
  return (
    <button className="icon-button" type="button" aria-label={ariaLabel} onClick={onClick}>
      {children}
    </button>
  )
}

function TasksListIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <rect x="4" y="5" width="4" height="4" rx="1" fill="currentColor" />
      <rect x="4" y="10" width="4" height="4" rx="1" fill="currentColor" />
      <rect x="4" y="15" width="4" height="4" rx="1" fill="currentColor" />
      <path d="M11 7h9M11 12h9M11 17h9" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" />
    </svg>
  )
}

function SendIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M3 12 21 3l-4 18-4.4-6-5.6-1 16-11-9.9 13.8Z" fill="currentColor" />
    </svg>
  )
}

function CalendarIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <rect x="4" y="6" width="16" height="14" rx="3" fill="none" stroke="currentColor" strokeWidth="1.8" />
      <path d="M8 3v4M16 3v4M4 10h16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M8.5 13h3m1.5 0h2.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  )
}

function TeamIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="9" cy="8" r="2.5" fill="none" stroke="currentColor" strokeWidth="1.8" />
      <circle cx="15" cy="8" r="2.5" fill="none" stroke="currentColor" strokeWidth="1.8" />
      <path d="M4.5 18c.8-2.3 2.5-3.6 4.5-3.6s3.7 1.3 4.5 3.6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M10.5 18c.8-2.3 2.5-3.6 4.5-3.6s3.7 1.3 4.5 3.6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  )
}

function ChevronLeftIcon() {
  return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m14 6-6 6 6 6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
}

function ChevronRightIcon() {
  return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m10 6 6 6-6 6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
}

function ChevronDownIcon() {
  return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
}

function ChevronUpIcon() {
  return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 15 6-6 6 6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
}

function ChevronUpDownIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="m8 9 4-4 4 4M8 15l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

function WarningIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="m12 4 9 16H3L12 4Z" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
      <path d="M12 9v4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M12 16h.01" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  )
}

function CalendarMiniIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M7 3v3M17 3v3M4 8h16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      <rect x="4" y="5" width="16" height="15" rx="3" fill="none" stroke="currentColor" strokeWidth="1.8" />
    </svg>
  )
}

function TrashIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M9 5h6m-8 3h10m-8 0v9m4-9v9M7 8h10l-1 11H8L7 8Z" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

function CloseIcon() {
  return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6 18 18M18 6 6 18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></svg>
}

const timeOptions = ['8AM', '9AM', '10AM', '11AM', '12PM', '1PM', '2PM', '3PM', '4PM', '5PM', '6PM']
const categoryOptions = ['General', 'Football', 'Therapy', 'Marketing']

function mapCategoryToEventTone(category: string): Event['tone'] {
  if (category === 'Marketing') {
    return 'blue'
  }

  if (category === 'Football') {
    return 'pink'
  }

  return 'violet'
}

function mapEventToneToChipTone(tone: Event['tone']): CalendarChipTone {
  if (tone === 'blue') {
    return 'blue'
  }

  if (tone === 'pink') {
    return 'red'
  }

  return 'slate'
}

function getDaysInMonth(date: Date): number {
  return new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate()
}

function buildCalendarCells(monthDate: Date): Date[] {
  const firstDay = new Date(monthDate.getFullYear(), monthDate.getMonth(), 1)
  const offset = firstDay.getDay()
  const gridStart = new Date(firstDay.getFullYear(), firstDay.getMonth(), 1 - offset)
  const cells: Date[] = []

  for (let index = 0; index < 42; index += 1) {
    cells.push(new Date(gridStart.getFullYear(), gridStart.getMonth(), gridStart.getDate() + index))
  }

  return cells
}

function isSameDay(left: Date, right: Date): boolean {
  return left.getFullYear() === right.getFullYear() && left.getMonth() === right.getMonth() && left.getDate() === right.getDate()
}

function readStorage<T>(key: string, fallback: T): T {
  if (typeof window === 'undefined') {
    return fallback
  }

  try {
    const rawValue = window.localStorage.getItem(key)
    if (!rawValue) {
      return fallback
    }

    return JSON.parse(rawValue) as T
  } catch {
    return fallback
  }
}

function writeStorage<T>(key: string, value: T): void {
  if (typeof window === 'undefined') {
    return
  }

  try {
    window.localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // Ignore storage write failures (private mode/quota exceeded).
  }
}

function getNextEventId(events: Event[]): number {
  if (events.length === 0) {
    return 1
  }

  const maxId = events.reduce((max, event) => Math.max(max, event.id), 0)
  return maxId + 1
}

export default App
