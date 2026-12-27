// Generated from the Stitch design. Sample data only; not wired to Supabase yet.
import React from 'react'

export default function Messages() {
  return (
    <>
<div className={"flex-1 min-w-0 flex flex-col lg:flex-row pb-3xl md:pb-0"}>
<section aria-label={"Conversations"} className={"w-full lg:w-80 lg:shrink-0 bg-surface border-b lg:border-b-0 lg:border-r border-border-subtle flex flex-col"}>
<div className={"p-lg border-b border-border-subtle flex flex-col gap-md"}>
<h1 className={"font-headline text-headline-md text-on-surface"} data-design-text-token={"headline-md"}>{"Messages"}</h1>
<label data-component-id={"input-field-icon"} data-component-type={"input-field"} data-component-variant={"with-icon"} className={"relative flex items-center"}>
<span aria-hidden={"true"} className={"material-symbols-outlined text-on-surface-muted absolute left-md pointer-events-none"} style={{"fontSize": "18px"} as React.CSSProperties}>{"search"}</span>
<input id={"msg-search"} type={"search"} placeholder={"Search conversation history"} aria-label={"Search conversation history"} className={"w-full pl-2xl pr-md py-sm rounded-md bg-surface-elevated border border-border-subtle text-on-surface placeholder-on-surface-muted font-body text-body-sm focus:outline-none focus:ring-2 focus:ring-primary"} />
</label>
</div>
<div className={"p-sm flex flex-col gap-xs"}>
<button type={"button"} className={"w-full text-left p-md rounded-md bg-surface-elevated border border-border-subtle flex items-start gap-md"}>
<div className={"relative shrink-0"}>
<img src={"https://lh3.googleusercontent.com/aida/ALJJyrD2aqqiHOWcYpoctOSWreTGOCQzUNulD55ATUAhOqLsSIJt2MDaEPhZbyLpAJw4PRBL8OApKLdFVaJrz2SxAQvzg8MifOIqE7lRmpYdnh4CPO4Wmx70ufnRjF3TIMd-jYcT_3YwfgrX7_HJdv6zlEJYJxMHGRGaESOHKzsGAUm0emwnuWf4N01Mn2EYEd2nsP609vx7uB2Cm2J-LbX0ZmPdKZiDorN5zxFTWhXGKhNrJYwOdg"} alt={"Maya Chen"} className={"w-10 h-10 rounded-full object-cover"} />
<span className={"w-2.5 h-2.5 rounded-full bg-success border-2 border-surface-elevated absolute bottom-0 right-0"} aria-hidden={"true"}></span>
</div>
<div className={"flex-1 min-w-0 flex flex-col gap-xs"}>
<div className={"flex items-center justify-between gap-xs"}>
<span className={"font-title text-title-md text-on-surface"} data-design-text-token={"title-md"}>{"Maya Chen"}</span>
<span className={"font-mono text-mono-sm text-on-surface-muted tabular-nums"} data-design-text-token={"mono-sm"}>{"21:42"}</span>
</div>
<p className={"font-body text-body-sm text-on-surface-muted truncate"} data-design-text-token={"body-sm"}>{"Tea is ready—ping me when you open the room."}</p>
</div>
</button>
<button type={"button"} className={"w-full text-left p-md rounded-md border border-transparent hover:bg-surface-elevated flex items-start gap-md transition-colors duration-state-change ease-state-change"}>
<div className={"w-10 h-10 rounded-full bg-primary-container text-on-primary-container flex items-center justify-center shrink-0"}>
<span className={"material-symbols-outlined"} style={{"fontSize": "18px"} as React.CSSProperties} aria-hidden={"true"}>{"smart_display"}</span>
</div>
<div className={"flex-1 min-w-0 flex flex-col gap-xs"}>
<div className={"flex items-center justify-between gap-xs"}>
<span className={"font-title text-title-md text-on-surface"} data-design-text-token={"title-md"}>{"Watch Room Links"}</span>
<span className={"font-mono text-mono-sm text-on-surface-muted tabular-nums"} data-design-text-token={"mono-sm"}>{"Tue"}</span>
</div>
<p className={"font-body text-body-sm text-on-surface-muted truncate"} data-design-text-token={"body-sm"}>{"Kyoto Rainy Evening Walk (4K)"}</p>
</div>
</button>
</div>
</section>
<section aria-label={"Active conversation with Maya Chen"} className={"flex-1 min-w-0 flex flex-col justify-between bg-background"}>
<header className={"hidden md:flex items-center justify-between px-xl py-md bg-surface border-b border-border-subtle"}>
<div className={"flex items-center gap-md"}>
<img src={"https://lh3.googleusercontent.com/aida/ALJJyrD2aqqiHOWcYpoctOSWreTGOCQzUNulD55ATUAhOqLsSIJt2MDaEPhZbyLpAJw4PRBL8OApKLdFVaJrz2SxAQvzg8MifOIqE7lRmpYdnh4CPO4Wmx70ufnRjF3TIMd-jYcT_3YwfgrX7_HJdv6zlEJYJxMHGRGaESOHKzsGAUm0emwnuWf4N01Mn2EYEd2nsP609vx7uB2Cm2J-LbX0ZmPdKZiDorN5zxFTWhXGKhNrJYwOdg"} alt={"Maya Chen"} className={"w-10 h-10 rounded-full object-cover border border-border-subtle"} />
<div className={"flex flex-col"}>
<span className={"font-title text-title-md text-on-surface"} data-design-text-token={"title-md"}>{"Maya Chen"}</span>
<span className={"flex items-center gap-xs font-label text-label-sm text-on-surface-muted"} data-design-text-token={"label-sm"}>
<span className={"w-2 h-2 rounded-full bg-success inline-block"} aria-hidden={"true"}></span>{" Online · Tokyo "}</span>
</div>
</div>
<div className={"flex items-center gap-sm"}>
<a href={"/watch"} className={"inline-flex items-center gap-xs px-md py-sm rounded-md bg-surface-elevated border border-border-subtle text-on-surface font-label text-label-md hover:bg-border-subtle"}>
<span className={"material-symbols-outlined"} style={{"fontSize": "16px"} as React.CSSProperties} aria-hidden={"true"}>{"smart_display"}</span>
<span data-design-text-token={"label-md"}>{"Watch together"}</span>
</a>
<a href={"/call"} aria-label={"Video call Maya"} className={"inline-flex items-center justify-center w-9 h-9 rounded-md bg-surface-elevated border border-border-subtle text-on-surface hover:bg-border-subtle"}>
<span className={"material-symbols-outlined"} style={{"fontSize": "18px"} as React.CSSProperties} aria-hidden={"true"}>{"videocam"}</span>
</a>
</div>
</header>
<div id={"message-stream"} className={"flex-1 p-lg md:p-xl flex flex-col gap-lg overflow-y-auto"}>
<div className={"flex justify-center"}>
<span className={"px-md py-xs rounded-full bg-surface border border-border-subtle font-label text-label-sm text-on-surface-muted"} data-design-text-token={"label-sm"}>{"Today"}</span>
</div>
<div className={"msg-item flex flex-col gap-xs items-start max-w-[32rem]"}>
<div className={"px-lg py-md rounded-md bg-surface border border-border-subtle text-on-surface font-body text-body-md"} data-design-text-token={"body-md"}>{" Just got back from the walk. Look at the rain outside the cafe earlier. "}</div>
<span className={"font-mono text-mono-sm text-on-surface-muted tabular-nums"} data-design-text-token={"mono-sm"}>{"21:18"}</span>
</div>
<div className={"msg-item flex flex-col gap-xs items-start max-w-[24rem]"}>
<div className={"rounded-md overflow-hidden border border-border-subtle bg-surface"}>
<img src={"/img-dfb1c0ca.jpg"} alt={"Two coffee cups beside a rain-streaked cafe window"} className={"w-full aspect-video object-cover"} />
</div>
<span className={"font-mono text-mono-sm text-on-surface-muted tabular-nums"} data-design-text-token={"mono-sm"}>{"21:19"}</span>
</div>
<div className={"msg-item flex flex-col gap-xs items-end self-end max-w-[32rem]"}>
<div className={"px-lg py-md rounded-md bg-primary text-on-primary font-body text-body-md"} data-design-text-token={"body-md"}>{" That looks so calm. Let's finish Past Lives at 20:30 my time? "}</div>
<div className={"flex items-center gap-xs"}>
<span className={"font-mono text-mono-sm text-on-surface-muted tabular-nums"} data-design-text-token={"mono-sm"}>{"21:24"}</span>
<span className={"material-symbols-outlined text-primary"} style={{"fontSize": "16px"} as React.CSSProperties} aria-label={"Read"}>{"done_all"}</span>
</div>
</div>
<div className={"msg-item flex flex-col gap-xs items-start max-w-[24rem]"}>
<div className={"px-md py-sm rounded-md bg-surface border border-border-subtle flex items-center gap-md"}>
<button id={"voice-play-btn"} type={"button"} aria-label={"Play voice message"} className={"w-8 h-8 rounded-full bg-primary text-on-primary flex items-center justify-center shrink-0"}>
<span id={"voice-play-icon"} className={"material-symbols-outlined"} style={{"fontSize": "18px", "fontVariationSettings": "'FILL' 1"} as React.CSSProperties} aria-hidden={"true"}>{"play_arrow"}</span>
</button>
<div className={"flex items-center gap-xs"} aria-hidden={"true"}>
<span className={"w-1 h-3 bg-primary rounded-full"}></span>
<span className={"w-1 h-5 bg-primary rounded-full"}></span>
<span className={"w-1 h-4 bg-primary rounded-full"}></span>
<span className={"w-1 h-6 bg-on-surface-muted rounded-full"}></span>
<span className={"w-1 h-3 bg-on-surface-muted rounded-full"}></span>
<span className={"w-1 h-5 bg-on-surface-muted rounded-full"}></span>
<span className={"w-1 h-2 bg-on-surface-muted rounded-full"}></span>
</div>
<span className={"font-mono text-mono-sm text-on-surface-muted tabular-nums"} data-design-text-token={"mono-sm"}>{"0:18"}</span>
</div>
<span className={"font-mono text-mono-sm text-on-surface-muted tabular-nums"} data-design-text-token={"mono-sm"}>{"21:39"}</span>
</div>
<div className={"msg-item flex flex-col gap-xs items-start max-w-[32rem]"}>
<div className={"px-lg py-md rounded-md bg-surface border border-border-subtle text-on-surface font-body text-body-md"} data-design-text-token={"body-md"}>{" Tea is ready—ping me when you open the room. "}</div>
<span className={"font-mono text-mono-sm text-on-surface-muted tabular-nums"} data-design-text-token={"mono-sm"}>{"21:42"}</span>
</div>
<div className={"flex items-center gap-sm text-on-surface-muted"}>
<span className={"px-md py-xs rounded-full bg-surface border border-border-subtle font-label text-label-sm text-on-surface-muted"} data-design-text-token={"label-sm"}>{" Maya is typing... "}</span>
</div>
</div>
<div className={"bg-surface border-t border-border-subtle p-md md:p-lg flex flex-col gap-sm"}>
<div id={"emoji-tray"} className={"hidden p-sm rounded-md bg-surface-elevated border border-border-subtle flex items-center gap-sm flex-wrap"}>
<button type={"button"} className={"emoji-pick px-sm py-xs rounded-sm hover:bg-border-subtle text-body-lg"}>{"😊"}</button>
<button type={"button"} className={"emoji-pick px-sm py-xs rounded-sm hover:bg-border-subtle text-body-lg"}>{"😂"}</button>
<button type={"button"} className={"emoji-pick px-sm py-xs rounded-sm hover:bg-border-subtle text-body-lg"}>{"🍿"}</button>
<button type={"button"} className={"emoji-pick px-sm py-xs rounded-sm hover:bg-border-subtle text-body-lg"}>{"🎬"}</button>
<button type={"button"} className={"emoji-pick px-sm py-xs rounded-sm hover:bg-border-subtle text-body-lg"}>{"☕"}</button>
<button type={"button"} className={"emoji-pick px-sm py-xs rounded-sm hover:bg-border-subtle text-body-lg"}>{"👍"}</button>
</div>
<form id={"msg-form"} className={"flex items-center gap-xs sm:gap-sm"}>
<button type={"button"} aria-label={"Attach image"} className={"inline-flex items-center justify-center w-9 h-9 sm:w-10 sm:h-10 rounded-md bg-surface-elevated text-on-surface-muted border border-border-subtle hover:text-on-surface shrink-0"}>
<span className={"material-symbols-outlined"} style={{"fontSize": "18px"} as React.CSSProperties} aria-hidden={"true"}>{"image"}</span>
</button>
<button id={"emoji-toggle-btn"} type={"button"} aria-label={"Open emoji picker"} className={"inline-flex items-center justify-center w-9 h-9 sm:w-10 sm:h-10 rounded-md bg-surface-elevated text-on-surface-muted border border-border-subtle hover:text-on-surface shrink-0"}>
<span className={"material-symbols-outlined"} style={{"fontSize": "18px"} as React.CSSProperties} aria-hidden={"true"}>{"sentiment_satisfied"}</span>
</button>
<input id={"msg-input"} type={"text"} placeholder={"Write a message..."} aria-label={"Message input"} className={"flex-1 min-w-0 px-md py-sm rounded-md bg-surface-elevated border border-border-subtle text-on-surface placeholder-on-surface-muted font-body text-body-md focus:outline-none focus:ring-2 focus:ring-primary"} />
<button type={"button"} aria-label={"Record voice message"} className={"inline-flex items-center justify-center w-9 h-9 sm:w-10 sm:h-10 rounded-md bg-surface-elevated text-on-surface-muted border border-border-subtle hover:text-on-surface shrink-0"}>
<span className={"material-symbols-outlined"} style={{"fontSize": "18px"} as React.CSSProperties} aria-hidden={"true"}>{"mic"}</span>
</button>
<button type={"submit"} aria-label={"Send message"} className={"inline-flex items-center justify-center px-md sm:px-lg h-9 sm:h-10 rounded-md bg-primary text-on-primary font-label text-label-md hover:opacity-90 shrink-0"}>
<span data-design-text-token={"label-md"}>{"Send"}</span>
</button>
</form>
</div>
</section>
</div>
    </>
  )
}
