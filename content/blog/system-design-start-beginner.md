---
title: "System Design: Start Beginner"
description: "Most engineers can draw a Twitter architecture diagram. Ask them to design the schema for posts, likes, and reactions, they freeze. Here's the right order to learn system design."
date: "May 15, 2026"
readTime: "17 min read"
tags: ["engineering"]
---

Did you ever think about how a system handles 1 million users? Most engineers jump straight to "design Twitter for 1B users" before understanding what a primary key is. That's the wrong starting point, and it's the reason so many system design conversations collapse into buzzwords: sharding, caching, queues, thrown around without anyone agreeing on what problem they're solving.

This post follows one order, start to finish: Requirements, Core Entities, API, Data Flow, High Level Design, then Deep Dives. One running example carries the whole thing: a small social app where people post photos, like posts, and message each other.

---

**TL;DR**, if you're in a hurry:
- Start from requirements (functional + non-functional), not infrastructure
- Define the core entities and the API before touching any infrastructure
- Trace the data flow for one real action end to end, then build the pieces it needs
- Stateless servers + a shared cache layer (Redis) is the foundation of scalable architecture

---

## Requirements

Before you draw a single box, write down two lists.

### Functional Requirements

What the product actually does. For our social app, that's three verbs: post, like, message. Keep this list short. A common mistake is trying to spec the entire feature roadmap up front. Stay targeted on the two or three actions that define the product, and let everything else come later.

Functional requirements are your "Users/Clients should be able to..." statements. These are the core features of your system and should be the first thing you discuss with your interviewer 

- Users should be able to post tweets
- Users should be able to follow other users
- Users should be able to see tweets from users they follow

### Non-functional Requirements

These read differently than functional requirements: not "users should be able to post a photo," but "the system should be able to..." or "the system should be...". For our app, that's statements like:

- The system should be highly available, prioritizing availability over consistency
- The system should be able to scale to support 1M+ DAU (Daily Active Users)
- The system should be low latency, rendering a like in under 200ms

Each line pairs a quality with a trade-off or a number, and stops there, no justification attached. That's deliberate: "the system should be low latency" is true of almost every app and says nothing; "rendering a like in under 200ms" says exactly what you're building toward, and only one of those is useful in a design doc or an interview.

Coming up with the right ones for your system is the hard part. A short checklist helps, pick the 3-5 that actually bite for your system, not all of them, and each one is really a trade-off between two sides:

| Consideration | Lean this way... | ...unless |
|---|---|---|
| **CAP Theorem** — a network partition forces the choice (partition tolerance itself isn't optional) | **AP**: a stale answer still beats no answer, e.g. a like count off by a few | **CP**: a wrong answer is worse than none, e.g. a payment or a seat that double-books |
| **Environment constraints** — how flaky is the client's connection, battery, bandwidth? | **More on the server**: batch pushes instead of a live socket on 3G, compress before it reaches the phone | **More on the client**: connection and device are solid, no reason to round-trip work it can do itself |
| **Scalability** — steady growth, or a spike some event causes? Reads or writes growing faster? | **Caching + read replicas**: reads dominate, e.g. a feed gets viewed far more than posted to | **Sharding + partitioning**: writes dominate or spike hard, e.g. a flash sale or a viral post |
| **Latency vs throughput** — which specific request can't afford to feel slow, and which can be batched instead? | **Optimize for latency**: anything in the user's direct path, e.g. a like button at ~5ms | **Optimize for throughput**: batch writes behind a queue, e.g. 50/flush → 10,000 writes/sec, at the cost of p99 jumping to ~100ms |
| **Durability** — can this data be lost? | **Cheap, best-effort storage**: losing it is a shrug, e.g. a view count or typing indicator | **Replicated, backed-up storage**: losing it is a real loss, e.g. a sent message or payment record |
| **Security & compliance** — what protection, access control, or regulation applies? | **Open and fast**: data is already public, e.g. a username or public photo | **Encrypted, access-controlled**: data is private or regulated, e.g. a DM or payment info |
| **Fault tolerance** — how much downtime can the system absorb unnoticed? | **Single instance, no failover**: low-stakes, downtime just means retry later | **Redundancy + failover**: critical path, e.g. login or checkout, where downtime loses the user |

Pick your 3-5, attach a number to each, and move on — the rest of this post builds the system those numbers actually require.

### Capacity Estimation

In an interview, or in production planning, the goal is one number: how many servers to run. Getting there means estimating three things in order, traffic, storage, compute, each one feeding the next. Powers of 2 make the arithmetic fast:

| Power of 2 | ≈ Decimal | Name |
|---|---|---|
| 2^10 | 1 thousand | KB |
| 2^20 | 1 million | MB |
| 2^30 | 1 billion | GB |
| 2^40 | 1 trillion | TB |

Start from DAU (Daily Active Users) and work outward. Say our app has 100M DAU, each posting 10 things a day and reading 1,000:

```
Writes = 100M × 10    = 1B posts/day
Reads  = 100M × 1,000 = 100B reads/day   → 100:1 read/write ratio
```

That 100:1 ratio alone decides most of what comes later: a read can often be answered without doing new work for it, but every write has to land somewhere authoritative, which is exactly what the compute estimate below is sized for.

Storage follows the same logic. If 10% of posts carry a photo:

```
1 text post  ≈ 500 bytes   → 500 bytes × 1B posts    = 0.5 TB/day
1 photo post ≈ 2 MB        → 2 MB × 100M photo posts = 200 TB/day

Total ≈ 200.5 TB/day → photos dominate the number, not text
```

And compute, sized for the write path specifically, since every write has to be processed while a read can often be answered without doing new work. 1B writes/day works out to about 11,500/sec; round down to 10,000 and assume 10ms of CPU per write:

```
10,000 writes/s × 10ms = 100,000 ms/s of CPU needed
1 core = 1,000 ms/s    →  100 cores  →  ÷4 cores/server = 25 servers
```

25 servers, sized for writes alone, sitting behind a load balancer. Which is exactly where High Level Design picks up, once the data model and API exist to justify it.

---

## Core Entities

Before any API, write down what the system is actually storing and how those things relate. This is the part most people skip on the way to the architecture diagram, and it's also why that diagram ends up as fan fiction: a box labeled "database" with nothing underneath it. For the social app, four entities cover everything, and the relationships are what actually matter: a `Photo` belongs to one `User`, a `Like` ties exactly one `User` to one `Photo`, and a `Message` connects two `User` rows, one as sender, one as receiver.

```mermaid
erDiagram
    USER ||--o{ PHOTO : posts
    USER ||--o{ LIKE : gives
    USER ||--o{ MESSAGE : sends
    USER ||--o{ MESSAGE : receives
    PHOTO ||--o{ LIKE : receives

    USER {
        string id
        string username
        datetime created_at
    }
    PHOTO {
        string id
        string user_id
        string caption
        string url
        datetime created_at
    }
    LIKE {
        string id
        string user_id
        string photo_id
        datetime created_at
    }
    MESSAGE {
        string id
        string sender_id
        string receiver_id
        string body
        datetime created_at
    }
```

Read each line as a sentence, `||` means "exactly one," `o{` means "zero or many":

- A `User` **posts** many `Photo`s
- A `User` **gives** many `Like`s
- A `User` **sends** many `Message`s, and **receives** many `Message`s
- A `Photo` **receives** many `Like`s

So a `Message` always has exactly one sender and one receiver, but a `User` can have none, one, or thousands of each.

Every endpoint in the next section maps to one of these. `POST /photos` creates a `Photo`. `POST /likes` creates a `Like` tied to a `User` and a `Photo`. Nothing in High Level Design (sharding, caching, queues) makes sense without this list existing first: you shard a table, not a vague idea of "the database."

---

## API / System Interface

Concretely, the API surface for these entities looks like this:

```
GET  /home
GET  /feed
POST /likes
POST /photos
POST /messages
```

Three protocols can carry that traffic, and they solve different problems. Think of the API as the menu for this app: REST is a regular printed menu everyone already knows how to read, GraphQL lets the customer build a custom order from the same ingredients, and gRPC is the fast internal radio the kitchen staff use with each other, never handed to a customer.

| Protocol | Best for | Wire format | Trade-off |
|---|---|---|---|
| **REST** | Public APIs: cacheable, debuggable in a browser, every client already speaks it | JSON, human-readable | Fixed response shape, every client gets the same fields, so over- or under-fetching shows up once clients' needs diverge |
| **GraphQL** | Several clients (web, iOS, a partner) reading the same entity but needing different fields | JSON, shape defined by the client's query | A client-defined query is a client-defined load on your database; harder to cache, and the complexity moves to the server |
| **gRPC** | Internal service-to-service calls, where you control both ends | Protobuf, binary (~65% smaller than JSON) | Not browser-native, a web client can't call it directly without a proxy, and the payload isn't human-readable to debug |

**REST** is the default for a public API: cacheable, debuggable in a browser, and every client library on earth already speaks it. Unless you have a specific reason to reach for something else, start here. `POST /photos` in full looks like this:

```
POST /v1/photos
Request:
{
  "caption": "sunset at the beach",
  "image": "<binary or base64>"
}

Response: 201 Created
{
  "id": "photo_8f2a1",
  "url": "https://cdn.app.com/photos/8f2a1.jpg",
  "caption": "sunset at the beach",
  "created_at": "2026-05-15T10:00:00Z"
}
```

Three details in that shape matter more than they look:

**Naming** follows a few rules that make an API predictable on sight, before anyone reads a single line of docs:

- Plural nouns for collections: `/photos`, not `/photo`
- Nouns, not verbs: the HTTP verb already says what's happening (`POST /likes`, not `/like-a-post`)
- Nest only to express real ownership, and stop at one level: `/users/{id}/photos` for one user's photos, not `/users/{id}/photos/{id}/likes/{id}/comments`
- Path params say *which* resource (`/photos/8f2a1`); query params filter or shape the response (`/feed?limit=20&cursor=xyz`), never the other way around

**Versioning** is what keeps old clients working the moment that shape has to change. Three places to carry the version, each with a different trade-off:

| Where | Looks like | Trade-off |
|---|---|---|
| URI path | `/v1/photos` | Visible and cacheable by URL, easiest to poke at in a browser, but the version is baked into every link a client stores |
| Header | `Accept: application/vnd.app.v2+json` | Cleaner URLs, but invisible in logs and harder to test by hand |
| Query param | `/photos?version=2` | Easy to add, just as easy for a client to forget, mixes with filtering params |

This post uses the URI path, `/v1/photos`, because it's the one you can paste into a browser and read back. The rule for *when* to bump it: only on a breaking change, a field renamed or removed, a type changed, something optional becoming required. A new optional field or a new endpoint isn't breaking, ship that on the existing version. When `/v1/` does have to become `/v2/`, keep `/v1/` alive long enough for clients to migrate, not for an afternoon, and surface the deprecation somewhere clients actually see it, a response header, not a changelog nobody reads.

**GraphQL** still earns its complexity even past that trade-off: skip it for a single-client CRUD API, REST is less work for the same result, and skip it for a public API where query cost has to stay predictable.

**JSON vs Protobuf**, same payload, same fields:

| | JSON | Protobuf |
|---|---|---|
| Format | Human-readable, text-parsed | Binary, deserialized straight into memory |
| This payload | `{"user_id":"abc-123","name":"Maula","age":24}` → ~100 bytes | binary-encoded → ~35 bytes, ~65% smaller |
| At 50,000 msg/sec, one chat service pushing to a notification service | 5 MB/s | 1.75 MB/s |
| Use it when | A human needs to read the payload: a browser tab, `curl`, a log line, a public API client you don't control | Both ends are your own services, and the bytes never need to mean anything to a person |

That gap compounds: over a month, it's hundreds of gigabytes of intra-datacenter transfer that didn't need to exist.

---

## Data Flow

Before the infrastructure, trace what actually happens, step by step, when a user hits `POST /photos`. Every piece named here gets built up properly in the next section:

```mermaid
flowchart TD
    Client -->|"1. POST /v1/photos"| LB[Load Balancer]
    LB -->|"2. routes to any"| Server[Stateless App Server]
    Server -->|"3. writes image"| Storage[("Object Storage<br/>S3 / R2")]
    Server -->|"4. writes row,<br/>invalidates cache"| DB[("Database + Cache")]
    Server -->|"5. pushes job"| Queue[["Queue"]]
    Server ==>|"6. 201 Created, user sees it now"| Client
    Queue -.->|"7. picked up later, independent"| Worker["Worker:<br/>thumbnail, notify, async"]

    linkStyle 5 stroke:#22c55e,stroke-width:3px
    linkStyle 6 stroke:#94a3b8,stroke-width:1.5px
```

What each step is actually doing:

1. **Client → Load Balancer**: the request itself, `POST /v1/photos`
2. **Load Balancer → Server**: routed to whichever stateless app server is free, any of them can handle it
3. **Server → Object Storage**: the raw image file itself, the actual bytes (jpg/png), gets written to S3/R2, which hands back a URL like `https://cdn.app.com/photos/8f2a1.jpg`
4. **Server → Database + Cache**: the `Photo` row gets written to the correct shard, just the metadata, `id`, `user_id`, `caption`, that `url` from step 3, `created_at`, never the image bytes themselves, and the stale cache entry gets invalidated
5. **Server → Queue**: a background job gets pushed, the slow work is deferred, not done inline
6. **Server → Client**: responds `201 Created` right away, the client sees the photo immediately
7. **Queue → Worker**: picked up later, independent of the request that triggered it, thumbnail, notify followers, async

Follow the arrows and one thing jumps out: step 6 loops straight back to the client, while step 7 only fires off the queue, dotted, disconnected from the request that triggered it. Notice step 6 happens before step 7 finishes. The user never waits on the slow part. That single ordering choice, respond first, do the slow work after, is the reason a queue exists at all, and it's worth holding onto before High Level Design explains each box in the flow above.

---

## High Level Design

### Scaling: Up or Out?

Start concrete. One backend, one database, 1,000 users: the box sits around 12% CPU, completely fine. Then the app grows. 1,000 users becomes a million, and the same box is pinned at 100% CPU, every request competing for the same core. At that point you have two options.

| | Vertical scaling (scale up) | Horizontal scaling (scale out) |
|---|---|---|
| What it means | Make the existing machine bigger: more RAM, more CPU, more storage | Add more machines instead of upgrading the one you have |
| What it costs | ~1,150x the price for ~128x the compute, the "exponential cost" problem, in actual numbers | Complexity, and a lot of it: statelessness, coordination, a network hop per request |
| The ceiling | Hard: no server has infinite cores, and the "one super server" is a single point of failure | None, in practice: the fleet keeps growing as long as you keep adding boxes, and any one box can die without taking the rest down |
| Code changes | None, simplest option to reach for first | Requires the app tier to be stateless |
| Use it when | A stateful piece that's hard to split, a database, a cache node, or you just need relief fast and the ceiling is still far off | A stateless app tier that's already saturated, or you need to survive a single box dying, not just handle more load |

```mermaid
flowchart LR
    subgraph V["Vertical: same box, bigger"]
        direction LR
        V1["Small server<br/>1 CPU, 1 GB RAM<br/>~$0.012/hr"] -->|upgrade| V2["Large server<br/>128 CPUs, 1,952 GB RAM<br/>~$13.34/hr"]
    end

    subgraph H["Horizontal: more boxes"]
        direction LR
        LB["Load Balancer<br/>10,000 req/sec"] --> H1["Server<br/>~1,000 req/sec"]
        LB --> H2["Server<br/>~1,000 req/sec"]
        LB --> H3["Server<br/>~1,000 req/sec"]
        LB --> H4["...7 more"]
    end
```

Same problem, 10,000 requests/sec to handle, two different shapes: one box replaced by a bigger box, or one box replaced by ten smaller ones sharing the load.

Don't treat that complexity as optional. It's the price of staying up when a machine dies at 3am, and the next few sections are about paying it well.

### The Load Balancer

The moment you have multiple servers, clients can't be handed a list of IPs and left to pick one. You need a traffic cop in front of the fleet. All requests hit the load balancer, which routes them across healthy servers using one of a few strategies:

| Strategy | How it routes | Best for | Trade-off |
|---|---|---|---|
| **Round Robin** | Distribute in order, A → B → A → B | Simple, predictable traffic, servers of roughly equal size | Blind to load, one slow or heavy request can still pile up on a server that just "happened" to be next in line |
| **Least Connection** | Whichever server is doing the least work right now | Uneven request sizes, where some requests take far longer than others | The load balancer has to track live connection counts per server, more state to keep accurate than just counting in order |
| **IP Hash** | The same client always lands on the same server | A server-local cache matters, e.g. session affinity | Uneven if many clients share one IP (behind a corporate NAT), and a server going down reshuffles every client that was pinned to it |

Where you place the load balancer in the OSI model changes what it's allowed to see. The seven layers, bottom to top:

1. Physical — the actual cables, radio, voltage; raw bits on the wire
2. Data Link — frames those bits for a local network; MAC addresses, Ethernet, Wi-Fi
3. Network — routes packets between networks by IP address
4. **Transport** — reliable delivery between two endpoints; TCP/UDP, ports
5. Session — opens and keeps track of a conversation between two machines
6. Presentation — translates format, encryption, compression between systems
7. **Application** — what the software actually speaks; HTTP, the layer an API lives at

A load balancer sits at either Layer 4 or Layer 7, and the difference is everything:

| | Layer 4 (Transport) | Layer 7 (Application) |
|---|---|---|
| Routing basis | Source/destination IP and port, a connection hash | URL path, host header, cookies, JWT/auth headers, HTTP method |
| Protocols | Any TCP, UDP, QUIC, raw streams | HTTP/1.1, HTTP/2, HTTP/3, WebSocket, gRPC |
| TLS / SSL | Usually pass-through, the backend decrypts | Typically terminated at the proxy, can re-encrypt upstream |
| Latency & CPU | Lowest latency, minimal CPU, just forwarding packets | Higher latency and CPU, parsing, buffering, TLS work |
| Balancing algorithms | Connection hashing, round robin | Least outstanding requests, weighted, content-aware |
| Health checks | TCP/port reachability | Endpoint checks, e.g. `/healthz`, status codes |
| Client IP | Often preserved directly, or via the PROXY protocol | Usually passed via `X-Forwarded-For` |
| Common picks | AWS NLB, Azure Load Balancer, HAProxy (TCP mode), NGINX stream, Cilium/Katran | AWS ALB, Azure Application Gateway, Envoy, Traefik, NGINX (HTTP), Kong |
| Reach for it when | A CDN edge pushing raw video bytes, a game server's UDP stream, anything where every millisecond compounds and the content genuinely doesn't matter | The default for almost everything else, it's what routed our `POST /photos` call in the data flow above |

![Layer 4 load balancer: routes by IP and port only](/images/blog/system-design/layer4-lb.png)

*This is **Layer 4**: the load balancer only sees the raw packet, an IP and a port. It has no idea what's inside, so it forwards to Server A or Server B essentially blind to content.*

![Layer 7 load balancer: routes by URL, headers, and cookies](/images/blog/system-design/layer7-lb.png)

*This is **Layer 7**: the load balancer reads the actual HTTP request, `GET /video`, cookies and all, and routes on that. A request to `/video` goes to the video server; a different path, like `/checkout`, would go to the payment server instead.*

The shortcoming of each is the other's strength: Layer 4 is fast precisely because it refuses to look, Layer 7 can route and terminate TLS precisely because it does. For our photo app, Layer 7 wins without much of a fight.

### The "State" Problem

Horizontal scaling introduces a problem vertical scaling never had: each server only remembers what happened on itself. Walk through what that means for one user:

```mermaid
sequenceDiagram
    participant A as User A
    participant S1 as Server 1
    participant S2 as Server 2

    A->>S1: Log in
    Note over S1: Session saved in<br/>Server 1's RAM only

    A->>S2: Next click
    Note over S2: No idea who<br/>User A is
    S2-->>A: Logged out
```

Nothing crashed. The system just split one user's story across two machines that don't talk to each other.

![Stateful architecture: session tied to a single server](/images/blog/system-design/stateful-problem.png)

A tempting patch is **sticky sessions**: always route User A to Server A. It works, but it quietly makes auto-scaling pointless. If Server A dies, User A loses everything anyway.

![Sticky sessions: when Server A goes down, the user loses their session](/images/blog/system-design/sticky-sessions.png)

The real fix is to go **stateless**: the server keeps zero information about the user in its own memory. Move session data out of the server and into a shared layer like Redis, and any server can validate any request by checking it there.

```mermaid
sequenceDiagram
    participant C as Client
    participant S1 as Server 1
    participant R as Redis
    participant S2 as Server 2

    C->>S1: Request
    S1->>R: check session
    R-->>S1: valid
    S1-->>C: respond

    Note over S1: Server 1 dies

    C->>S2: Request
    S2->>R: check session
    R-->>S2: still valid
    S2-->>C: respond
```

Treat your servers like cattle, not pets. Kill any one of them, replace it instantly, and lose zero user data. The state lives in Redis, not in the server. This is also step 2 of the data flow above: any stateless server can pick up that `POST /photos` call.

![Stateless architecture: session stored in Redis, any server can handle any request](/images/blog/system-design/stateless-solution.png)

**Stateless vs Stateful**:

| | Stateless | Stateful |
|---|---|---|
| Session lives | In a shared store (Redis), not the server | In the server's own memory |
| Scaling | Any server handles any request, horizontal scaling is free | Needs sticky sessions, scaling adds coordination |
| A server dying | Loses nothing, the next request just lands elsewhere | Loses every session that was pinned to it |
| Cost | A network hop to the shared store on every request | None, reading local memory is instant |
| Use it when | The default for anything behind a load balancer: auth, API servers, our photo app | A single long-lived connection where the state *is* the connection: a WebSocket, a game server tick, the database itself |

### Proxies: Forward vs Reverse (optional)

Two terms that sound similar and mean opposite things:

| | Forward Proxy | Reverse Proxy |
|---|---|---|
| Acts on behalf of | The client | The server |
| Hides | Your IP, from the server you're talking to | Which backend actually handled the request, from the client |
| Real-world example | A VPN | The load balancer from the last section |
| Also handles | Content filtering and access control for everyone behind it, caching outgoing requests, bypassing geo-restrictions | SSL termination, so backend servers don't pay the cost of decrypting HTTPS, and caching responses without hitting the origin at all |
| Use it when | A client needs to hide its identity or location, or an org wants to filter and cache outgoing traffic for everyone behind it | A server fleet needs to be a single address to the outside world, routing, SSL, caching, before the client ever sees a backend |
| Trade-off | The client has to be configured to use it, it does nothing for the server's own scalability | It's a new single point of failure and a new hop on every request, unless it's made redundant itself |

A minimal stack, so far, looks like this:

```mermaid
flowchart LR
    Internet --> RP["Reverse Proxy<br/>(SSL)"]
    RP --> LB["Layer 7<br/>Load Balancer"]
    LB --> S1["Stateless<br/>Server"]
    LB --> S2["Stateless<br/>Server"]
    LB --> S3["Stateless<br/>Server"]
    S1 --> Redis[("Redis")]
    S2 --> Redis
    S3 --> Redis
    Redis --> DB[("Database")]
```

### The Database Becomes the Bottleneck

Every request that hits the same database eventually turns it into the ceiling on the whole system. The fix is almost never a bigger database. It's a cache in front of it, basically a cheat-sheet with the answers to the questions people ask most, so the database only gets bothered with the rare question nobody's asked yet. Say the same `Photo` row gets requested 10,000 times:

```
9,999 requests → served from Redis (in-memory)
    1 request  → actually hits the database (disk)
```

The database barely notices. This only works because reads are idempotent: asking for the same thing twice doesn't change anything, so it's safe to cache, replicate, or serve from anywhere.

```mermaid
flowchart TD
    Users["1 Million Users"] --> LB["Load Balancer"]
    LB --> S1["Server"]
    LB --> S2["Server"]
    LB --> S3["Server"]
    LB --> S4["Server"]
    S1 --> Cache[("Cache<br/>Redis, in-memory")]
    S2 --> Cache
    S3 --> Cache
    S4 --> Cache
    Cache -->|"served from memory"| DB[("Database<br/>Primary, writes")]
```

That's also why read scaling is the easier half of this problem. A few tools, stacked, each one catching what the last one missed:

```mermaid
flowchart TD
    Client["Client request"] --> CDN["CDN<br/>edge copy, close to the reader"]
    CDN -->|miss| Cache["Cache<br/>Redis / Memcached"]
    Cache -->|miss| Replica["Read Replica<br/>serves reads independently"]
    Replica -->|miss, or a write| Primary[("Primary<br/>source of truth")]
    Primary -.->|write-ahead log| Replica
    Primary -.->|shaped for one query pattern| CQRS[("CQRS<br/>read model")]
```

- **CDNs** catch anything static, images, video, JS/CSS bundles, geographically close to the reader, before a request even reaches your infrastructure.
  - **Miss**: that edge location has never served this file before, or its copy expired
  - **On miss**: pulls the file from your origin once, caches it there, every nearby reader after that hits the edge instead
- **Caches** (Redis/Memcached) hold key-value pairs in RAM, a `Photo` row, a session, a pre-computed feed, anything requested more than once.
  - **Miss**: the key was never cached, its TTL expired, or it got evicted to make room for something else
  - **On miss**: the server reads the real source (a replica or the primary), returns the result, and writes it into the cache so the next request for that same key hits memory instead
- **Read replicas** catch everything else: a primary streams its write-ahead log to followers, and the followers serve reads independently.

- **CQRS** is the odd one out, not a fallback layer but a different shape entirely. Here's the actual problem it solves: loading one user's feed means joining `Photo` with `User` (for the poster's name) and counting `Like` rows, every single time someone opens the feed. Do that join on every read, and the database works just as hard whether 10 people check their feed or 10 million. CQRS's fix is to do that join once, at write time, instead of every time at read time:

  ```mermaid
  flowchart LR
      Write["Write: a Photo gets<br/>posted, or liked"] -->|"emits event"| Read["Read model updates:<br/>a pre-joined feed_item row"]
      Read --> Query["GET /feed just reads<br/>that row, no joins"]
  ```

  - The normal write model, `Photo`, `User`, `Like`, keeps working exactly as before, nothing about writing changes
  - The read model is a second copy of the data, already flattened and pre-joined, built to answer exactly one question fast
  - It updates asynchronously after the write, so it's eventually consistent, a like might take a moment to show up in someone's feed count
  - Not a default: reach for it only once a join you can't avoid gets slow enough, and gets read often enough, to be worth maintaining a second copy of the data for

Put the read and write paths side by side and the cache-aside pattern falls out on its own: a read checks the cache first and only falls through to a replica on a miss, and a write goes straight to the primary, which ships its change log to the replicas and tells the cache to drop the now-stale key.

```mermaid
sequenceDiagram
    participant C as Client
    participant Cache as Redis Cache
    participant Replica as Read Replica
    participant Primary as Primary DB

    C->>Cache: GET photo:8f2a1
    alt cache hit
        Cache-->>C: return cached value
    else cache miss
        Cache->>Replica: read replica
        Replica-->>Cache: row data
        Cache-->>C: return value, now cached
    end

    Note over C,Primary: Write path is separate

    C->>Primary: UPDATE
    Primary-->>C: ACK
    Primary-->>Replica: WAL stream, async
    Primary-->>Cache: invalidate cache key
```

Notice the write path never touches the cache directly, only invalidates it. The cache is never the source of truth. It's a disposable, rebuildable shortcut to it.

Writes are the hard half of this problem, because a write has to land somewhere authoritative. There's no "serve it from the nearest cache" option for data that's about to change:

- **Sharding**: split the dataset by a key, so different writes land on different nodes. It's about *where* the data lives, more machines means more total write capacity.
- **Batching**: buffer writes in Kafka or a queue and apply them in bulk. Throughput goes up; so does end-to-end latency, and that's the trade, not a side effect. It's about *when* writes get applied, same machine, grouped instead of one at a time.

They're not competing fixes, they solve different axes of the same problem, and a sharded system can still batch writes within each shard.

### Sharding: When One Database Isn't Enough

Replicas solve read load, but they don't add write capacity. Every write still funnels through the one primary. When writes alone outgrow a single machine, replication stops being the answer, and the fix is to partition the data itself, like splitting one overloaded warehouse into several regional ones, each responsible for its own slice of customers.

Here's the part that actually matters, how a request finds the right shard. Something, usually the app itself, or a thin routing layer in front of the database, checks the key *before* any query goes out, so it already knows which node to talk to:

```mermaid
flowchart LR
    Req["Request: user_id 14,000,000"] --> Key{"Which range does<br/>14,000,000 fall in?"}
    Key -->|"0–10M"| A["Shard A"]
    Key -->|"10M–20M"| B["Shard B"]
    Key -->|"20M–30M"| C["Shard C"]
```

Sharding and replication aren't competing strategies, they stack. Each shard keeps its own primary and its own read replicas:

```mermaid
flowchart LR
    subgraph SA["Shard A — users 0–10M"]
        PA["Primary, writes"] --> RA1["Replica, reads"]
        PA --> RA2["Replica, reads"]
    end
    subgraph SB["Shard B — users 10M–20M"]
        PB["Primary, writes"] --> RB1["Replica, reads"]
        PB --> RB2["Replica, reads"]
    end
```

The same idea works on a simple keyed table: rows whose key falls in `A` to `G` live on one shard, `H` to `Z` on another, each a complete, independent table on its own node.

```mermaid
flowchart TD
    T["Table, keyed A–Z<br/>ARC1, BRK8, BRK9, HOS8, WGT4, WGT6"]
    T -->|"key A–G"| S1["Shard 1<br/>ARC1, BRK8, BRK9"]
    T -->|"key H–Z"| S2["Shard 2<br/>HOS8, WGT4, WGT6"]
```

The gain is linear write scaling: add a shard, add capacity. The cost shows up the moment a query needs more than one key. "Get this one user's photos" is still cheap, but "get everyone's photos in this city" now has to fan out across every shard and merge the results, and rebalancing a shard that gets hot is its own project. This is a months-of-engineering decision, not a config flag.

### Batching: Trading Latency for Throughput

Sharding adds machines. Batching doesn't add anything, it just stops treating every write as its own trip to the database. Buffer writes, in memory or in a queue like Kafka, and flush them as one bulk statement instead of many round trips:

```mermaid
flowchart LR
    subgraph In["Millions of individual writes, arriving one at a time"]
        W1["Write"]
        W2["Write"]
        W3["Write"]
        W4["..."]
    end
    In --> Buf["Buffer<br/>in memory, or a Kafka queue"]
    Buf -->|"flush every 100ms,<br/>50 writes per batch"| DB[("Database<br/>one bulk statement")]
```

Nothing here is new infrastructure, it's the same database, just fed differently: instead of 50 separate round trips, it gets woken up once and handed 50 rows at a time. It's the same batching the table back in Non-functional Requirements already put numbers on:

```
No batching: 1 write per request  → 1,000 writes/sec, each lands in ~5ms
Batched:     50 writes per flush  → 10,000 writes/sec, but the first write
             (every 100ms)          in each batch now waits up to 100ms
```

Fewer round trips, more total throughput on the same hardware, that's the entire mechanism. The cost is two-fold: latency, the first write in a batch sits around waiting for the batch to fill before it's committed, and durability, a buffered write that hasn't flushed yet is gone if the process crashes before it does.

It's the cheaper fix to try first, no new machine, no partition key to choose. Reach for it before sharding, not instead of it, when the write path is throughput-bound rather than capacity-bound: too many small writes, not too much data for one node to hold.

### Where Files Don't Belong

A profile photo or a video doesn't belong inside a relational database:

- **Why not**: it bloats the database, slows down every backup, and buys you nothing a dedicated store doesn't already do better
- **Where it goes instead**: object storage (S3, R2), a separate store built for exactly this
- **Why a CDN sits in front**: a delivery truck parked near every city, so files are served from somewhere close to the reader instead of from your origin every time

That's the data flow from before, zoomed into what actually happens once a file is involved, the "writes image" and "pushes job" parts specifically:

Concretely, say someone uploads `vacation.jpg`:

```mermaid
sequenceDiagram
    participant C as Client
    participant S as Backend
    participant OS as Object Storage
    participant DB as Sharded DB
    participant Q as Queue
    participant W as Worker

    C->>S: POST /upload (vacation.jpg)
    S->>OS: write the raw bytes
    OS-->>S: url: cdn.app.com/photos/8f2a1.jpg
    S->>DB: write row {id, type, caption, url}
    S->>Q: push thumbnail job
    S-->>C: 200 OK {url: cdn.app.com/photos/8f2a1.jpg}

    Note over C,S: Client has the URL now, nothing left to wait on

    Q->>W: picked up later, async
    W->>OS: write the thumbnail
    W-->>DB: mark ready
```

The URL comes back to the client in step 3, before the thumbnail job has even started, the client was never waiting on it to begin with. The last two steps happen on a worker's own schedule, disconnected from this request entirely.

Reading a file back is a different, simpler path, no queue involved, because nothing there is slow enough to defer. Say that same client later asks for photo `8f2a1`:

```mermaid
sequenceDiagram
    participant C as Client
    participant S as Backend
    participant Cache as Cache
    participant DB as Sharded DB
    participant CDN as CDN
    participant OS as Object Storage

    C->>S: GET /photos/8f2a1
    S->>Cache: look up 8f2a1
    alt cache hit
        Cache-->>S: row {url}
    else cache miss
        S->>DB: read row
        DB-->>S: row {url}
        S->>Cache: cache it
    end
    S-->>C: {url: cdn.app.com/photos/8f2a1.jpg}

    Note over C: renders an img tag pointed at that url

    C->>CDN: GET cdn.app.com/photos/8f2a1.jpg
    alt edge has it
        CDN-->>C: image, served from the nearest edge
    else edge miss
        CDN->>OS: fetch the bytes once
        OS-->>CDN: bytes
        CDN-->>C: image, now cached at this edge too
    end
```

Two separate lookups, and the backend only does the first one. The metadata (`url: cdn.app.com/photos/8f2a1.jpg`) goes through the same cache-then-shard path as any other read. The actual image bytes never touch the backend at all, the client's browser fetches those straight from the CDN using the URL it was handed, and the CDN only bothers object storage the first time any edge location sees that URL. Put this next to the sharded database from the last section, and the system now has three distinct places data can live, each doing the one thing it's good at: cache for hot reads, shards for structured records, object storage + CDN for anything large and mostly-static, with a queue absorbing whatever's too slow to do inline.

![Full architecture: load balancer, servers, cache, two sharded databases, blob storage behind a CDN, and a queue feeding background workers](/images/blog/system-design/full-architecture-files.png)

---

## Deep Dives

With the high-level design in place, these are the follow-up questions that actually separate a working system from a fragile one.

### Planning for Failure

Servers crash, databases go down, and regions disappear eventually, to every system that runs long enough. That's not a hypothetical to design around later.

The "when" is a cost comparison, not a feeling: redundancy means running extra machines and extra ops surface, so it's worth building the moment the cost of an outage (locked-out users, lost revenue, lost trust) outgrows the cost of running two of everything instead of one. For most products past their first few thousand users, that line gets crossed fast. Redundancy shows up in a few concrete forms:

- **Multiple servers**: one dies, the others keep serving.
- **Replicated data**: every write lives in two or more places.
- **Health checks**: ping every few seconds, pull whatever stops answering.
- **Retries**: a failed call gets tried again, ideally somewhere else.
- **Failover**: the primary dies, a replica takes its place automatically.

The goal was never "nothing ever fails." It's that failure in one part doesn't take down everything else.

### Observability: Seeing What the System Is Doing

A distributed system fails in ways a single server never could: one slow dependency, three services away, with no single obvious stack trace. Three tools turn that into something debuggable:

- **Logs** tell you what happened.
- **Metrics** tell you how the system is behaving, over time.
- **Traces** tell you how one request moved across every service it touched. On our `POST /photos` flow, a trace is what shows you whether a slow upload stalled at object storage, the queue, or the worker.

Skip these, and a production incident turns into a group chat full of guesses. This is also the last piece on the diagram: everything built so far, watched end to end:

![The same architecture with an observability layer added after the workers: logs, metrics, and traces covering every piece](/images/blog/system-design/full-architecture-observability.png)

### The Over-Engineering Trap

It's tempting to read a list like this and think system design means adding as much infrastructure as possible. It doesn't. Every component you add is also something that can break, and something somebody has to operate at 3am:

- A cache can go stale.
- A queue can deliver the same message twice.
- A replica can lag behind the primary.
- Sharding makes every cross-partition query harder.
- A service per verb (microservices) trades function calls for network calls, and network calls fail in ways function calls don't.
- Kafka buys an ordered, durable log and decouples producers from consumers, and it's one more distributed system you now have to run.
- Kubernetes automates scaling and healing, and it's a second control plane to understand before the first incident.
- Ten databases, one per feature, means ten things to back up, patch, and page someone about.

None of this is an argument against using them. It's an argument for using them because something actually broke, not because they looked good on a diagram.

### The Method

The question that matters, every time: what problem appeared that forced you to add this component? Not what's trendiest, not what the last company you worked at used. A real, observed bottleneck forces it. The loop is four steps, repeated:

```
1. Start simple: one server is correct until it isn't
2. Find the break: what failed, under real load
3. Smallest fix: resolve that bottleneck, nothing more
4. Repeat
```

That loop, applied honestly, is most of what "system design" actually is. Here's roughly what each lever costs and when it's worth pulling:

| Lever | Gains | Costs | When to reach for it |
|---|---|---|---|
| Fix the bottleneck (profile first) | Often free; multiplies every later lever | Needs real profiling skill; sometimes isn't enough alone | Always first, before any infrastructure change |
| Vertical scaling | Zero code changes, simple ops, fastest relief | Fixed ceiling, one failure domain, steep price at the top | Default first infra move; stateful DBs; short-term relief |
| Caching (Redis/Memcached) | Orders-of-magnitude latency drop; absorbs hot keys | Invalidation is hard; staleness windows; stampede risk | Any read-heavy path with repeated or idempotent reads |
| Read replicas | Linear read scaling; geo-locality | Replication lag; adds no write capacity | Read-heavy, tolerant of seconds-old data; after caching |
| CDN / edge caching | Latency close to users globally; absorbs static traffic | Cache-invalidation races; TLS termination at the edge | Any public-facing system with static or cacheable assets |
| Horizontal scaling (stateless tier) | No real ceiling; cheap per unit; fault tolerant | Requires stateless design; a network hop per request | Stateless app tier once a single box is saturated |
| Vertical partitioning | Easy, incremental, reversible | Finite, smallest unit is a table | Moderate growth, schema splits naturally; before sharding |
| Sharding | Linear write scaling; isolated hot partitions | Cross-shard queries painful; rebalancing is months of work | Write-heavy, dataset exceeds what one node can hold |

---

## Where This Leaves You

Start to finish, that's the ladder: requirements, entities, API, data flow, infrastructure built only where a real bottleneck forced it, through caching, replicas, sharding, object storage, redundancy, and observability. Every piece on that ladder exists because something specific broke first, not because it looked good on an architecture diagram.

Deliberately left out: the deeper mechanics of consistency, quorum reads/writes, vector clocks, and what happens when two regions have to agree with each other. Those only make sense once you've felt the problem they solve, which, if you've gotten this far, you're close to.

Before reaching for the next piece of infrastructure, check which rung your current system is actually standing on.
