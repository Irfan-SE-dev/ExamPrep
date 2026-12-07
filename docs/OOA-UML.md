# ExamPrep OOA and UML guide

This document models the implemented ExamPrep application. It is an academic analysis model: entities map to MongoDB documents, boundaries to React screens/API endpoints, and controls to Express route modules and domain functions. Names such as `ResourceService` are logical responsibilities, not JavaScript classes that currently exist as `class` declarations.

## 1. System introduction and requirements

ExamPrep is a web knowledge base for Air University study materials. Students discover and download approved resources organized by subject and Course Learning Outcome (CLO). Contributors upload resources for faculty review. Students can rate or flag a resource, while administrators moderate content and manage accounts and course taxonomy. The delivered system uses React, Express, MongoDB, private file storage, and cookie-based JWT sessions.

### Functional requirements

| ID | Requirement |
|---|---|
| FR-01 | Register, sign in/out, verify email when configured, recover/change password, and edit profile. |
| FR-02 | Enforce Viewer, Contributor, and Admin permissions on the server; administrators can manage account role and suspension. |
| FR-03 | Contributors upload PDF, PNG/JPEG, or UTF-8 TXT resources; validate required metadata, size (25 MiB maximum), and file content. |
| FR-04 | Tag every resource with an existing subject and a CLO belonging to that subject. Admins maintain subjects and CLOs. |
| FR-05 | Find approved resources by keyword, subject, CLO, format, category, date range, minimum rating, and sort order. |
| FR-06 | Preview PDFs/images and render TXT as plain text, C++, Python, or LaTeX formulae. |
| FR-07 | Viewers and Contributors set one updateable 1–5 star rating for an approved resource. |
| FR-08 | Viewers and Contributors mark resources helpful or report inaccurate/outdated material; admins review reports. |
| FR-09 | Admins approve/reject pending resources, archive/restore, recommend, correct tags, and delete resources. |
| FR-10 | Authenticated users download approved files; admins may inspect unapproved files. |
| FR-11 | Show in-app notifications for moderation and activity; users view and mark their notifications read. |
| FR-12 | Admins view basic analytics and export CSV. |
| FR-13 | Users view upload/rating history and update their profile/password. |

AI summaries appeared in the proposal but are not implemented; exclude them from the current diagrams (or mark them explicitly as future scope).

### Non-functional requirements and limits

| ID | Requirement / target | Implementation status |
|---|---|---|
| NFR-01 Performance | Proposal: 95% of searches under 3 seconds at 200 concurrent users. | Search has paging, indexes, and a 5-second database aggregation limit; target has not been load-tested. |
| NFR-02 Scalability | Proposal: 5,000+ students and 10,000+ resources. | Not capacity-certified. |
| NFR-03 Security | Secure authentication, password hashing, protected data/files. | bcrypt hashes, signed HttpOnly cookie sessions, server-side role checks, request limits, private files, origin checks; production requires HTTPS/configuration. |
| NFR-04 Availability | Proposal: 99.5% during academic semesters. | Not availability-certified. |
| NFR-05 Usability | New user completes core tasks within 5 minutes. | UI exists; target needs a usability study. |
| NFR-06 Maintainability | Modular, documented structure. | React pages/components and separated Express route/model modules. |
| NFR-07 Compatibility | Latest two Chrome/Firefox/Edge versions and mobile browsers. | Browser/device coverage needs formal verification. |
| NFR-08 Integrity | No data loss; checksum verification proposed. | File validation and private storage exist; checksum guarantee is not implemented. |
| NFR-09 Compliance | Follow institutional privacy/data governance. | Requires institutional review; do not claim certification. |
| NFR-10 Admin response | Moderation action under 1 second. | Not benchmarked. |

## 2. Classes and responsibilities

Visibility notation: `+` public, `-` private, `#` protected. Data types use UML-style names (`UUID`, `String`, `DateTime`, `Boolean`, `Integer`, `Decimal`, `Enum`, `List<T>`). In JavaScript/Mongoose, identifiers are ObjectIds and timestamps are Date values. Methods describe responsibilities and expected result types; they are not a claim that each is a class method in the source.

### Entity classes

| Class | Attributes | Methods |
|---|---|---|
| `User` | `- id: UUID`; `- name: String`; `- email: String`; `- passwordHash: String`; `- role: UserRole`; `- suspended: Boolean`; `- emailVerified: Boolean`; `- sessionVersion: Integer`; `- createdAt: DateTime` | `+ changeProfile(name: String): User`; `+ verifyEmail(): Boolean`; `+ changePassword(hash: String): Boolean`; `+ can(permission: Permission): Boolean` |
| `Subject` | `- id: UUID`; `- code: String`; `- name: String`; `- clos: List<CLO>` | `+ addCLO(clo: CLO): Subject`; `+ updateCLO(clo: CLO): Subject`; `+ containsCLO(cloId: UUID): Boolean` |
| `CLO` *(embedded value/entity)* | `- id: UUID`; `- code: String`; `- description: String` | `+ update(code: String, description: String): CLO` |
| `Resource` | `- id: UUID`; `- title: String`; `- description: String`; `- category: ResourceCategory`; `- language: RenderMode`; `- subjectId: UUID`; `- cloId: UUID`; `- uploaderId: UUID`; `- storageName: String`; `- originalName: String`; `- mimeType: String`; `- sizeBytes: Integer`; `- status: ResourceStatus`; `- recommended: Boolean`; `- rejectionReason: String`; `- reviewedById: UUID?`; `- reviewedAt: DateTime?`; `- createdAt: DateTime` | `+ approve(admin: User): Resource`; `+ reject(admin: User, reason: String): Resource`; `+ resubmit(file: File, metadata: ResourceMetadata): Resource`; `+ archive(): Resource`; `+ isVisibleTo(user: User): Boolean` |
| `Rating` | `- id: UUID`; `- resourceId: UUID`; `- userId: UUID`; `- stars: Integer`; `- updatedAt: DateTime` | `+ setStars(value: Integer): Rating`; `+ summarize(resourceId: UUID): RatingSummary` |
| `Feedback` | `- id: UUID`; `- resourceId: UUID`; `- userId: UUID`; `- kind: FeedbackKind`; `- reason: String`; `- resolved: Boolean`; `- createdAt: DateTime` | `+ update(kind: FeedbackKind, reason: String): Feedback`; `+ resolve(): Boolean` |
| `Notification` | `- id: UUID`; `- userId: UUID`; `- resourceId: UUID?`; `- message: String`; `- read: Boolean`; `- createdAt: DateTime` | `+ markRead(): Boolean` |
| `AccountToken` | `- id: UUID`; `- userId: UUID`; `- hash: String`; `- purpose: TokenPurpose`; `- expiresAt: DateTime` | `+ isValid(now: DateTime): Boolean`; `+ consume(): Boolean` |

Enums: `UserRole = {Viewer, Contributor, Admin}`; `ResourceStatus = {pending, approved, rejected, archived}`; `ResourceCategory = {notes, past-paper, code, diagram, other}`; `RenderMode = {plain, cpp, python, latex}`; `FeedbackKind = {helpful, inaccurate, outdated}`; `TokenPurpose = {reset, verify}`.

### Boundary classes

| Class | Attributes | Methods |
|---|---|---|
| `AuthPage` | `- formState: FormState`; `- error: String?` | `+ register(name: String, email: String, password: String): Promise<User>`; `+ signIn(email: String, password: String): Promise<User>`; `+ signOut(): Promise<void>` |
| `LibraryPage` | `- filters: ResourceFilter`; `- page: Integer`; `- results: List<ResourceView>` | `+ search(filter: ResourceFilter): Promise<Page<ResourceView>>`; `+ open(resourceId: UUID): Promise<ResourceView>`; `+ download(resourceId: UUID): Promise<File>` |
| `UploadPage` | `- draft: ResourceMetadata`; `- file: File?` | `+ submit(draft: ResourceMetadata, file: File): Promise<Resource>`; `+ revise(resourceId: UUID, draft: ResourceMetadata, file: File): Promise<Resource>` |
| `ResourceDetailPage` | `- resource: ResourceView`; `- renderMode: RenderMode` | `+ rate(stars: Integer): Promise<ResourceView>`; `+ sendFeedback(kind: FeedbackKind, reason: String): Promise<void>`; `+ preview(mode: RenderMode): RenderedContent` |
| `MyUploadsPage` | `- resources: List<ResourceView>` | `+ loadMine(): Promise<List<ResourceView>>`; `+ viewStatus(resourceId: UUID): ResourceView` |
| `AdminPage` | `- pending: List<ResourceView>`; `- reports: List<Feedback>` | `+ review(resourceId: UUID, decision: ReviewDecision): Promise<Resource>`; `+ manageAccess(userId: UUID, change: AccessChange): Promise<User>`; `+ loadAnalytics(): Promise<Analytics>` |
| `AccountPage` | `- profile: User`; `- notifications: List<Notification>` | `+ updateProfile(name: String): Promise<User>`; `+ loadNotifications(): Promise<List<Notification>>`; `+ markRead(notificationId: UUID): Promise<Notification>` |

### Control classes

| Class | Attributes | Methods |
|---|---|---|
| `AuthController` | `- userRepository: UserRepository`; `- sessionService: SessionService` | `+ register(input: Registration): Promise<User>`; `+ login(email: String, password: String): Promise<Session>`; `+ logout(session: Session): void`; `+ authorize(user: User, role: UserRole): Boolean` |
| `ResourceController` | `- resourceRepository: ResourceRepository`; `- fileStore: FileStore` | `+ search(filter: ResourceFilter, user: User): Promise<Page<ResourceView>>`; `+ upload(input: ResourceInput, file: File, user: User): Promise<Resource>`; `+ resubmit(id: UUID, input: ResourceInput, file: File, user: User): Promise<Resource>`; `+ download(id: UUID, user: User): Promise<File>` |
| `ReviewController` | `- resourceRepository: ResourceRepository`; `- notificationService: NotificationService` | `+ decide(id: UUID, status: ResourceStatus, reason: String, admin: User): Promise<Resource>`; `+ archive(id: UUID, admin: User): Promise<Resource>`; `+ resolveReports(id: UUID, admin: User): Promise<Integer>` |
| `InteractionController` | `- ratingRepository: RatingRepository`; `- feedbackRepository: FeedbackRepository` | `+ rate(resourceId: UUID, stars: Integer, user: User): Promise<RatingSummary>`; `+ giveFeedback(resourceId: UUID, kind: FeedbackKind, reason: String, user: User): Promise<Feedback>` |
| `AccountController` | `- userRepository: UserRepository`; `- tokenRepository: TokenRepository`; `- mailer: Mailer` | `+ requestReset(email: String): Promise<void>`; `+ resetPassword(token: String, password: String): Promise<void>`; `+ verifyEmail(token: String): Promise<void>`; `+ updateProfile(user: User, name: String): Promise<User>` |
| `AdminController` | `- userRepository: UserRepository`; `- subjectRepository: SubjectRepository` | `+ changeAccess(userId: UUID, change: AccessChange, admin: User): Promise<User>`; `+ maintainSubject(input: SubjectInput): Promise<Subject>`; `+ analytics(): Promise<Analytics>` |
| `NotificationController` | `- notificationRepository: NotificationRepository` | `+ list(user: User): Promise<List<Notification>>`; `+ markRead(id: UUID, user: User): Promise<Notification>` |

`Repository`, `Mailer`, and `FileStore` name persistence/infrastructure collaborators in the logical design. The implementation uses Mongoose model operations, `files.js`, and Nodemailer/local email previews rather than repository class instances.

## 3. Class diagram

This diagram shows principal entity, boundary, and control relationships. The list below the diagram gives multiplicities that can be hard to read in a dense drawing. Mermaid uses `+`/`-` for visibility; all attributes are private and exposed through boundary/control operations.

```mermaid
classDiagram
direction LR
class User {
  -UUID id
  -String name
  -String email
  -String passwordHash
  -UserRole role
  -Boolean suspended
  -Boolean emailVerified
  +can(Permission) Boolean
  +changeProfile(String) User
}
class Subject {
  -UUID id
  -String code
  -String name
  +containsCLO(UUID) Boolean
}
class CLO {
  -UUID id
  -String code
  -String description
}
class Resource {
  -UUID id
  -String title
  -String description
  -ResourceCategory category
  -RenderMode language
  -ResourceStatus status
  -String storageName
  -String mimeType
  -Integer sizeBytes
  +approve(User) Resource
  +reject(User,String) Resource
  +archive() Resource
  +isVisibleTo(User) Boolean
}
class Rating {
  -UUID id
  -Integer stars
  -DateTime updatedAt
  +setStars(Integer) Rating
  +summarize(UUID) RatingSummary
}
class Feedback {
  -UUID id
  -FeedbackKind kind
  -String reason
  -Boolean resolved
  +update(FeedbackKind,String) Feedback
  +resolve() Boolean
}
class Notification {
  -UUID id
  -String message
  -Boolean read
  +markRead() Boolean
}
class AccountToken {
  -UUID id
  -String hash
  -TokenPurpose purpose
  -DateTime expiresAt
  +isValid(DateTime) Boolean
  +consume() Boolean
}
class AuthPage { +signIn(String,String) Promise~User~ +register(String,String,String) Promise~User~ }
class LibraryPage { +search(ResourceFilter) Promise~Page~ +download(UUID) Promise~File~ }
class UploadPage { +submit(ResourceMetadata,File) Promise~Resource~ }
class ResourceDetailPage { +rate(Integer) Promise~ResourceView~ +sendFeedback(FeedbackKind,String) Promise~void~ }
class AdminPage { +review(UUID,ReviewDecision) Promise~Resource~ +loadAnalytics() Promise~Analytics~ }
class AccountPage { +updateProfile(String) Promise~User~ +markRead(UUID) Promise~Notification~ }
class AuthController { +register(Registration) Promise~User~ +login(String,String) Promise~Session~ +authorize(User,UserRole) Boolean }
class ResourceController { +search(ResourceFilter,User) Promise~Page~ +upload(ResourceInput,File,User) Promise~Resource~ +download(UUID,User) Promise~File~ }
class ReviewController { +decide(UUID,ResourceStatus,String,User) Promise~Resource~ +archive(UUID,User) Promise~Resource~ }
class InteractionController { +rate(UUID,Integer,User) Promise~RatingSummary~ +giveFeedback(UUID,FeedbackKind,String,User) Promise~Feedback~ }
class AdminController { +changeAccess(UUID,AccessChange,User) Promise~User~ +analytics() Promise~Analytics~ }
class AccountController { +requestReset(String) Promise~void~ +verifyEmail(String) Promise~void~ }
class NotificationController { +list(User) Promise~List~ +markRead(UUID,User) Promise~Notification~ }

Subject "1" *-- "1..*" CLO : contains (embedded)
User "1" --> "0..*" Resource : uploads
Subject "1" --> "0..*" Resource : categorizes
CLO "1" --> "0..*" Resource : tags
User "1" --> "0..*" Rating : submits
Resource "1" *-- "0..*" Rating : receives
User "1" --> "0..*" Feedback : submits
Resource "1" *-- "0..*" Feedback : receives
User "1" *-- "0..*" Notification : inbox
Resource "0..1" --> "0..*" Notification : refers to
User "1" *-- "0..*" AccountToken : requests

AuthPage ..> AuthController : HTTP
LibraryPage ..> ResourceController : HTTP
UploadPage ..> ResourceController : HTTP
ResourceDetailPage ..> InteractionController : HTTP
AdminPage ..> ReviewController : HTTP
AdminPage ..> AdminController : HTTP
AccountPage ..> AccountController : HTTP
AccountPage ..> NotificationController : HTTP
AuthController ..> User : reads/writes
ResourceController ..> Resource : reads/writes
ReviewController ..> Resource : changes status
ReviewController ..> Notification : creates
InteractionController ..> Rating : writes
InteractionController ..> Feedback : writes
AdminController ..> User : manages access
AdminController ..> Subject : maintains
AccountController ..> AccountToken : consumes
NotificationController ..> Notification : reads/updates
```

Multiplicity in words: each resource has exactly one uploader, subject, and CLO; each of those can be associated with many resources. A user can submit many ratings/feedback entries, but the database unique index allows at most one per user/resource pair (updates replace the previous value). A resource receives zero or many ratings/feedback records. Subject embeds one or more CLO value objects (the schema permits an empty list during setup). A notification belongs to exactly one user and may refer to zero or one resource. Account tokens belong to one user and may be zero or many over time.

## 4. Design decisions

- **Abstract classes:** no domain class is abstract in the delivered system. `User` is one entity with a `role` enum and server-side authorization; Viewer, Contributor, and Admin are permissions, not separate data structures. Making three subclasses would duplicate common account fields and misrepresent the implementation. The controls are separate responsibilities, not a fabricated abstract base class.
- **Inheritance:** none is required. Roles change over an account's lifetime, while the account identity and fields remain the same. Role checks express access differences more simply than inheritance.
- **Composition:** `Subject` owns embedded `CLO` subdocuments, so the diagram uses a filled diamond. `User` owns inbox `Notification` and account `AccountToken` records conceptually. A resource deletion also removes its dependent rating and feedback records and physical file, so these are shown as lifecycle composition. (MongoDB references do not themselves cascade; the application explicitly removes dependent records/files.)
- **Aggregation/association:** a resource points to a subject and CLO; those catalog objects exist independently and can categorize many resources. Their associations are not composition. `User` uploads `Resource`; user/resource life cycles are independent.
- **Cohesion and coupling:** each controller handles one feature area; entity records hold one kind of domain data. Pages call the API rather than reading MongoDB directly. Controls depend on model/persistence and file/email services through narrow operations. This keeps UI, business rules, storage, and external delivery responsibilities separate.

## 5. Use case diagram

Actors: `Student` is the shared actor; `Contributor` and `Admin` specialize it. `Email Service` is an external actor for verification/reset delivery when SMTP is configured. Account creation, search, view/download, rating, feedback, upload/resubmit, moderation, catalog maintenance, analytics, profile, notifications, and account management are included below. `<<include>>` means required shared behavior; `<<extend>>` means optional/conditional behavior.

```mermaid
flowchart LR
  Student[Student]
  Contributor[Contributor]
  Admin[Admin / Faculty]
  Mail[Email Service]
  subgraph System[ExamPrep Knowledge Base]
    UC1((Register / sign in / sign out))
    UC2((Browse, search and filter library))
    UC3((View resource))
    UC4((Download approved file))
    UC5((Rate resource))
    UC6((Give helpful / inaccurate / outdated feedback))
    UC7((Upload resource))
    UC8((Track uploads and feedback))
    UC9((Revise rejected resource))
    UC10((Review pending resource))
    UC11((Review reports))
    UC12((Manage subject and CLO catalog))
    UC13((Manage user access))
    UC14((View analytics / export CSV))
    UC15((Manage profile and password))
    UC16((View / mark notifications read))
    UC17((Verify email / reset password))
    UC18((Authenticate and check permission))
    UC19((Send account email))
  end
  Student --> UC1
  Student --> UC2
  Student --> UC3
  Student --> UC4
  Student --> UC5
  Student --> UC6
  Student --> UC15
  Student --> UC16
  Contributor --|> Student
  Contributor --> UC7
  Contributor --> UC8
  Contributor --> UC9
  Admin --|> Contributor
  Admin --> UC10
  Admin --> UC11
  Admin --> UC12
  Admin --> UC13
  Admin --> UC14
  Mail --> UC19
  UC2 -. "<<include>>" .-> UC18
  UC4 -. "<<include>>" .-> UC18
  UC5 -. "<<include>>" .-> UC18
  UC6 -. "<<include>>" .-> UC18
  UC7 -. "<<include>>" .-> UC18
  UC10 -. "<<include>>" .-> UC18
  UC9 -. "<<extend>> rejected only" .-> UC8
  UC5 -. "<<extend>>" .-> UC3
  UC6 -. "<<extend>>" .-> UC3
  UC17 -. "<<include>>" .-> UC19
  Student --> UC17
```

## 6. System sequence diagrams (black-box system)

Each SSD treats ExamPrep as one system lifeline. These six diagrams cover the major use-case groups; events are actor inputs and replies are system outputs. Error replies are alternatives to successful replies.

### SSD A — search, view, download, rate/report

```mermaid
sequenceDiagram
actor Student
participant System as ExamPrep System
Student->>System: signIn(email,password)
System-->>Student: session(user,role) or authenticationError
Student->>System: search(query,subject,clo,type,dates,minRating,sort,page)
System-->>Student: resourcePage(items,total,pages)
Student->>System: viewResource(resourceId)
System-->>Student: resourceDetails(previewMetadata,rating,feedback)
opt User requests original file
Student->>System: download(resourceId)
System-->>Student: file(bytes,filename) or accessError
end
opt User rates
Student->>System: setRating(resourceId,stars[1..5])
System-->>Student: updatedRatingSummary or validationError
end
opt User reports an issue
Student->>System: submitFeedback(resourceId,kind,reason)
System-->>Student: confirmation or validationError
end
```

### SSD B — upload, review, revise

```mermaid
sequenceDiagram
actor Contributor
actor Admin
participant System as ExamPrep System
Contributor->>System: getSubjectAndCLOChoices()
System-->>Contributor: catalog(subjects,clos)
Contributor->>System: upload(metadata,file)
System-->>Contributor: pendingResource(resourceId) or validationError
Admin->>System: listPendingResources()
System-->>Admin: pendingQueue
Admin->>System: inspectFile(resourceId)
System-->>Admin: preview(file) or fileError
Admin->>System: decide(resourceId,approve|reject,reason)
System-->>Admin: updatedResource or conflictError
System-->>Contributor: inAppNotification(status,feedback)
opt Contributor revises rejected item
Contributor->>System: resubmit(resourceId,updatedMetadata,correctedFile)
System-->>Contributor: pendingResource or ownership/statusError
end
```

### SSD C — account and profile

```mermaid
sequenceDiagram
actor User
participant System as ExamPrep System
User->>System: register(name,email,password)
System-->>User: account(session) or verificationRequired
opt User must verify or requests verification
User->>System: requestVerification(email)
System-->>User: genericDeliveryMessage
User->>System: verifyEmail(token)
System-->>User: verified or invalidOrExpiredToken
end
User->>System: login(email,password)
System-->>User: session(user,role) or authenticationError
User->>System: updateProfile(name)
System-->>User: updatedProfile
User->>System: changePassword(currentPassword,newPassword)
System-->>User: success(newSession) or validationError
opt User forgot password
User->>System: requestPasswordReset(email)
System-->>User: genericDeliveryMessage
User->>System: resetPassword(token,newPassword)
System-->>User: success or invalidOrExpiredToken
end
```

### SSD D — administrator and notifications

```mermaid
sequenceDiagram
actor Admin
participant System as ExamPrep System
Admin->>System: confirmAdminPassword(password)
System-->>Admin: confirmationWindow(10min) or denied
Admin->>System: manageAccount(userId,role,suspended)
System-->>Admin: updatedAccount or denied
Admin->>System: maintainSubjectOrCLO(data)
System-->>Admin: updatedCatalog or validationError
Admin->>System: requestAnalytics()
System-->>Admin: analyticsData
Admin->>System: exportAnalyticsCSV()
System-->>Admin: csvFile
Admin->>System: listReportsAndResolve(resourceId,resolve)
System-->>Admin: reportQueue or updatedReports
Admin->>System: listNotifications()
System-->>Admin: notifications(unreadCount)
Admin->>System: markNotificationRead(notificationId)
System-->>Admin: notification(read=true)
```

## 7. Object sequence diagrams

Lifeline mapping: `Boundary` is a page/API request; `Control` is a controller responsibility; `Entity` is a persisted object/model; `DB` and `FileStore` are infrastructure. Each diagram includes at least five lifelines, ten messages, and two combined fragments. `alt` shows mutually exclusive paths, `opt` optional behavior, and `loop` repeated work.

### Sequence A — upload and moderation

```mermaid
sequenceDiagram
actor Contributor
participant Upload as UploadPage (boundary)
participant RC as ResourceController (control)
participant Auth as AuthController (control)
participant Cat as Subject/CLO (entity)
participant Res as Resource (entity)
participant Files as FileStore
participant DB as MongoDB
participant Admin as AdminPage (boundary)
participant Review as ReviewController (control)
participant Notice as Notification (entity)
Contributor->>Upload: enter metadata and choose file
Upload->>RC: upload(input,file,session)
RC->>Auth: authorize(user,Contributor)
Auth-->>RC: allowed / denied
RC->>Cat: validate subject and CLO membership
Cat-->>RC: valid / invalid
RC->>Files: validate type, content, size
Files-->>RC: safe file / validation error
alt Invalid session, tag, or file
RC-->>Upload: 401/403/400/413 error
else Valid upload
RC->>Files: store(file,generatedName)
Files-->>RC: stored metadata
RC->>Res: create(status=pending,metadata,owner)
Res->>DB: insert resource
DB-->>Res: resourceId
Res-->>RC: pending Resource
RC-->>Upload: 201 resource summary
end
Admin->>Review: listPending()
Review->>DB: query pending Resources
DB-->>Review: pending queue
loop For each item selected for inspection
Admin->>Review: inspect(resourceId)
Review->>Files: read private file
Files-->>Review: preview bytes
Review-->>Admin: file preview
end
Admin->>Review: decide(approve or reject,reason)
Review->>Res: transition pending to decision
Res->>DB: conditional update(status=pending)
DB-->>Res: updated / no match
alt Review succeeded
Review->>Notice: create uploader notification
Notice->>DB: insert notification
Review-->>Admin: updated resource
else Already reviewed
Review-->>Admin: 409 conflict; refresh queue
end
```

### Sequence B — discover and interact

```mermaid
sequenceDiagram
actor Student
participant Library as LibraryPage (boundary)
participant RC as ResourceController (control)
participant Auth as AuthController (control)
participant Res as Resource (entity)
participant DB as MongoDB
participant Detail as ResourceDetailPage (boundary)
participant IC as InteractionController (control)
participant Rating as Rating (entity)
participant Feedback as Feedback (entity)
participant Notice as Notification (entity)
Student->>Library: enter filters and query
Library->>RC: search(filter,user)
RC->>Auth: authorize session
Auth-->>RC: allowed
RC->>Res: find approved matching resources
Res->>DB: aggregate filters, sort, page, rating
DB-->>Res: matching IDs and count
Res-->>RC: resource page
RC-->>Library: results and pagination
Student->>Detail: open selected resource
Detail->>RC: getDetails(resourceId)
RC->>DB: load resource and current user interactions
DB-->>RC: details and rating/feedback
RC-->>Detail: resource view
opt Student downloads file
Detail->>RC: download(resourceId)
RC->>Auth: authorize and check visibility
Auth-->>RC: allowed / denied
RC->>DB: load approved resource file metadata
DB-->>RC: storage path and MIME type
RC-->>Detail: original file or access error
end
opt Student submits rating
Student->>Detail: choose stars 1..5
Detail->>IC: rate(resourceId,stars,user)
IC->>Rating: upsert unique user/resource rating
Rating->>DB: update or insert
DB-->>Rating: saved rating
IC-->>Detail: updated summary
end
opt Student reports outdated or inaccurate content
Student->>Detail: choose kind and enter reason
Detail->>IC: giveFeedback(resourceId,kind,reason,user)
IC->>Feedback: upsert report; resolved=false
Feedback->>DB: update or insert
DB-->>Feedback: saved feedback
IC->>Notice: notify uploader with cooldown
Notice->>DB: insert notification
IC-->>Detail: report confirmation
end
```

### Sequence C — account and administrator actions

```mermaid
sequenceDiagram
actor User
participant AuthPage as AuthPage (boundary)
participant AC as AuthController (control)
participant UserEntity as User (entity)
participant Token as AccountToken (entity)
participant DB as MongoDB
participant Mail as Mailer
actor Admin
participant AdminPage as AdminPage (boundary)
participant AdC as AdminController (control)
participant Notice as Notification (entity)
User->>AuthPage: submit registration details
AuthPage->>AC: register(input)
AC->>DB: check existing email
DB-->>AC: available / duplicate
AC->>UserEntity: hash password and create Viewer
UserEntity->>DB: insert account
DB-->>UserEntity: account saved
alt Verification required
AC->>Token: create hashed single-use token and expiry
Token->>DB: insert token
AC->>Mail: send verification link
Mail-->>AC: delivered / unavailable
AC-->>AuthPage: verification prompt / delivery error
else Verification not required
AC-->>AuthPage: account and session
end
opt User requests password reset
AuthPage->>AC: requestReset(email)
AC->>UserEntity: find eligible account
UserEntity->>DB: lookup account
DB-->>UserEntity: account or none
AC->>Token: create reset token
Token->>DB: save hash and expiry
AC->>Mail: send reset link
AC-->>AuthPage: generic response
end
Admin->>AdminPage: enter current password for admin confirmation
AdminPage->>AdC: confirmAdmin(password)
AdC->>UserEntity: verify password and issue short session confirmation
UserEntity->>DB: read password hash
DB-->>UserEntity: hash
UserEntity-->>AdminPage: confirmed / denied
Admin->>AdminPage: change another account role or suspension
AdminPage->>AdC: changeAccess(userId,change,admin)
AdC->>DB: update role/suspension and increment sessionVersion
DB-->>AdC: updated User / not found
AdC->>Notice: create access-change notification
Notice->>DB: insert notification
AdC-->>AdminPage: result or authorization error
```

## 8. Activity diagram for all use-case groups

The activity spans student, contributor, admin, and system swimlanes. It covers session/account flows, discover/download/interact, submit/revise/review/report, and admin maintenance. Follow the branches for the use case being described; the omitted branches do not execute on every visit.

```mermaid
flowchart TB
  subgraph Student[Student / Viewer]
    A([Start]) --> B{Has account?}
    B -- No --> C[Register]
    B -- Yes --> D[Sign in]
    C --> E{Verification required?}
    E -- Yes --> F[Open verification link]
    E -- No --> G[Authenticated session]
    F --> G
    D --> H{Credentials valid and account active?}
    H -- No --> I[Show safe error / retry or reset password]
    I --> D
    H -- Yes --> G
    G --> J[Search and filter approved library]
    J --> K{Any result?}
    K -- No --> L[Adjust filters]
    L --> J
    K -- Yes --> M[Open resource detail]
    M --> N{Choose action}
    N -- Preview --> O[Render PDF/image/text/code/formula]
    N -- Download --> P[Request original file]
    N -- Rate --> Q[Submit or update 1-5 stars]
    N -- Feedback --> R[Submit helpful / inaccurate / outdated]
    O --> S{Continue?}
    P --> S
    Q --> S
    R --> S
    S -- Yes --> M
    S -- No --> T([End])
  end
  subgraph Contributor[Contributor]
    U[Open upload form] --> V[Choose subject, CLO, category, file]
    V --> W{Metadata valid and CLO belongs to subject?}
    W -- No --> X[Show validation error]
    X --> V
    W -- Yes --> Y{File type/content/size allowed?}
    Y -- No --> Z[Show file error]
    Z --> V
    Y -- Yes --> AA[Store file and create pending resource]
    AB[Read review notification] --> AC{Rejected?}
    AC -- Yes --> AD[Edit details and upload corrected file]
    AD --> AA
    AC -- No --> AE[Track status in My uploads]
  end
  G -->|Contributor role| U
  subgraph Admin[Admin / Faculty]
    AF[Open admin area] --> AG[Confirm current password]
    AG --> AH{Admin confirmation fresh and valid?}
    AH -- No --> AI[Show denied; request confirmation again]
    AI --> AG
    AH -- Yes --> AJ{Choose admin task}
    AJ -- Review submission --> AK[Inspect pending file]
    AK --> AL{Approve or reject?}
    AL -- Approve --> AM[Set approved and notify uploader]
    AL -- Reject --> AN[Set rejected with reason and notify uploader]
    AJ -- Review report --> AO[Inspect inaccurate/outdated reports]
    AO --> AP{Resolve report?}
    AP -- Yes --> AQ[Mark report resolved]
    AP -- No --> AR[Leave report open]
    AJ -- Catalog --> AS[Create/update subject or CLO]
    AJ -- User access --> AT[Change another user's role/suspension]
    AJ -- Analytics --> AU[View metrics or export CSV]
    AM --> AV([End admin task])
    AN --> AV
    AQ --> AV
    AR --> AV
    AS --> AV
    AT --> AV
    AU --> AV
  end
  AA --> AK
  R --> AO
```

## 9. State transition diagram: Resource

`Resource.status` is the lifecycle state in the implemented schema. Each label uses `event [guard] / action`. A reviewer must be an Admin; a resubmitter must own the rejected resource. Concurrent review uses a conditional update, so a stale decision gets a conflict instead of overwriting the first decision.

```mermaid
stateDiagram-v2
  [*] --> Pending: submit [valid contributor, metadata, file] / store file and create resource
  Pending --> Approved: approve [admin and still pending] / set reviewer and reviewedAt; notify uploader
  Pending --> Rejected: reject [admin and still pending, reason supplied] / save reason and reviewer; notify uploader
  Rejected --> Pending: resubmit [owner and still rejected, corrected file valid] / replace file, clear reason and review fields
  Approved --> Archived: archive [admin] / hide from student library
  Archived --> Pending: restore [admin] / require fresh moderation
  Approved --> [*]: delete [admin] / delete file, ratings, feedback; notify uploader
  Rejected --> [*]: delete [admin] / delete file, ratings, feedback; notify uploader
  Archived --> [*]: delete [admin] / delete file, ratings, feedback; notify uploader
  Pending --> [*]: delete [admin] / delete file and related records
```

States: `Pending` is private pending moderation; `Approved` is visible to students; `Rejected` is private and can be revised by its owner; `Archived` is hidden and can be restored to pending. Any unauthorized event or event with a false guard is rejected and leaves the state unchanged.

## 10. Diagram consistency checklist

- Use `User` with role values Viewer, Contributor, Admin throughout; actor specializations are not entity subclasses.
- A student library query returns only `approved` resources. Owners see their own status; only Admins can inspect pre-approval file bytes.
- Ratings and feedback require approved resources; one record per user/resource is updated in place.
- Upload and resubmit create/return to `pending`; rejection includes reason; review changes only a currently pending item.
- The resource belongs to one subject and one embedded CLO of that subject. CLOs are embedded in Subject in MongoDB.
- AI summarization and proposal NFR targets are not implemented/proven; identify them as future or unverified if included in a report.
