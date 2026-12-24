# What people want from a jigsaw game, and what Piecework does about it

Notes from a look at other jigsaw games, their players' reviews, and research on how people and
children do jigsaws (December 2026). They explain why trays, the variety picker, separate sessions and
Kids mode work the way they do.

Every claim carries a tag: **[VERIFIED]** the linked page was read and says so; **[INFERENCE]** a
conclusion drawn from such facts; **[ASSUMPTION]** a choice without direct evidence.

**How far to trust this.** The review evidence is thin: about ten top-rated Steam reviews per game,
three per Google Play listing, and two third-party summaries of 100 reviews each. It shows themes, not
frequencies. Player statements marked † were read through a tool that summarises pages.

## How people work a jigsaw

- Jigsaws draw on visual perception, mental rotation, scanning ("e.g., sorting puzzle pieces"), memory,
  and flexibility: "switching attention between different strategies".
  [VERIFIED: [Fissler et al. 2018, Frontiers in Aging Neuroscience](https://pmc.ncbi.nlm.nih.gov/articles/PMC6174231/)]
  So the table must support several ways of sorting at once, and changing one's mind. [INFERENCE]
- Of 299 regular puzzlers over 50 asked by a Japanese maker, 62.9 % do it for the sense of
  accomplishment, 43.5 % to work steadily alone, 31.1 % to relieve stress. The commonest size is
  1,000 to 1,499 pieces (28.8 %).
  [VERIFIED: [Yanoman survey, 2023](https://note.yanoman.co.jp/n/n6792014479cd?hl=en&gs=2ade3b64a063)]
- "IRL I would take bowls to collect pieces of similar color."†
  [VERIFIED: [Steam forum, Jigsaw Puzzle Dreams](https://steamcommunity.com/app/1653970/discussions/0/3832046780608090850)]
- Border first, then colour, is what hobby guides recommend. We found no study that measured it.
  [ASSUMPTION: common advice, e.g. [jigsaw.blog](https://jigsaw.blog/puzzle-tips-tricks/how-to-sort-jigsaw-puzzle-pieces-like-a-pro-the-ultimate-guide/)]

## What players like and dislike

| What players say | Source | In Piecework |
|---|---|---|
| **Missing trays**: "missing two very important features: a tray for you to collect pieces" | [Steam review](https://steamcommunity.com/id/wedge_one/recommended/1653970) | Up to six named trays, saved with the puzzle |
| **Trays taken away**: "The new single tray is not as good as the previous 4 trays… can't see how you can empty the tray" | [App Store](https://apps.apple.com/gb/app/jigsaw-puzzle/id495583717) | Several trays, and one press empties one |
| **Trays in the way**: "they get in my way for my style" | same app | The panel is closed until asked for, and trays work while it is closed |
| **Quick sorting is loved**: "sort them into bowls at the press of a button… actually tenable" | [Steam review, Masters of Puzzle](https://steamcommunity.com/profiles/76561198014896968/recommended/810360) | *Sort by colour, a tray for each* and *Put the border pieces in it* |
| **No clear space**: "doesnt give you a clear space to start your puzzle" | [Steam review](https://steamcommunity.com/profiles/76561199226716714/recommended/1653970) | *Clear the table into it* |
| **Samey pictures**: "narrow range of styles, and often containing large planes of a single color" | same review as quick sorting | The variety picker; puzzles up to 100 pieces skip pictures marked Hard and Expert |
| **False fits** are the drawback of alike pieces; "No false fits" is praised | [Steam review](https://steamcommunity.com/id/notmary/recommended/1653970) | Only true neighbours ever join; the new *Mixed* cut makes connectors differ |
| **Fussy snapping**: "multiple attempts to get it just right" | [Steam review](https://steamcommunity.com/profiles/76561198001152205/recommended/810360) | Already adjustable (Close, Normal, Generous) |
| **Lost history**: "They deleted my completed puzzles" | [Google Play, Magic Jigsaw](https://play.google.com/store/apps/details?id=com.bandagames.mpuzzle.gp) | Finished puzzles are kept and listed; *Back up all*; in Docker, a second copy on the server |
| **Ads** are the most common complaint (26 % and 45 % of two samples of 100) | [AppVulture, Android](https://appvulture.com/apps/jigsaw-puzzles-puzzle-games-android/), [iOS](https://appvulture.com/apps/jigsaw-puzzles-puzzle-games-ios/) | None, and no request to any other server |

All quotes [VERIFIED] on the linked pages.

**Not found:** no player quote complains of getting the *same* picture again. That part rests on the
numbers of our own catalogue: 61 of 282 pictures are wilderness and 7 are food, and after 21 random draws
the odds are better than even that one has repeated. [INFERENCE]

## Children

| Finding | Source | In Kids mode |
|---|---|---|
| Touch targets of at least 2 cm × 2 cm for young children | [VERIFIED: [Nielsen Norman Group](https://www.nngroup.com/articles/children-ux-physical-development/)] | Buttons of 84 px (about 2 cm on a tablet); pieces of 150 px at 6 pieces on a 1,024 px tablet |
| "Precise dragging of target… to a specific spot was hard for kids"; let them drag *or* tap | [VERIFIED: same article] | Both work, and pieces click in from further away |
| Three-year-olds go by trial and error; four-year-olds use the picture | [VERIFIED, abstract and summary only: [Doherty et al. 2021, Child Development](https://research-portal.uea.ac.uk/en/publications/piecing-together-the-puzzle-of-pictorial-representation-how-jigsa/)] | The picture shows faintly in the frame, and brightly on request |
| Made for ages 2½ to 5: 6 to 35 pieces that "cannot be accidentally rotated", icons instead of text, help that "only appears if necessary" | [VERIFIED: [Ravensburger Puzzle Junior](https://play.google.com/store/apps/details?id=com.ravensburger.puzzle.junior)] | 6, 12, 24 or 48 pieces, no turning, icons, help after 20 quiet seconds |
| "quite heart breaking for a small child to work so hard on a puzzle and as soon as they complete it it disappears" | [VERIFIED: [App Store review](https://apps.apple.com/us/app/id461777211)] | The finished picture stays until the child moves on |

[ASSUMPTION] The 20 seconds, the 1.5-second hold on the padlock and the snap distance are our own choices;
no source gives numbers. Kids mode has been tested by machine, **not yet with children**. Watching two or
three of them play would be worth more than any further reading.

**Known limit.** Two centimetres per piece is not possible for many pieces on a phone. Twelve pieces come out
at about 70 px there, and 48 is offered only on larger screens.

## Mystery puzzles

The picture stays hidden until the last piece is in. Jigsaw Explorer has them with the
["preview image" switched off](https://jigsawexplorer.com/use-a-jigsaw-puzzle-as-an-escape-room-idea), and boxed ones
often come with a [sealed envelope holding a hint](https://www.uncommongoods.com/product/murdle-mystery-jigsaw-puzzle).
[Search excerpts only; the first page refuses automated reading.] No player quote about them was found, for or
against.

[ASSUMPTION] So ours never force anybody to give up: the picture button has two clues (what kind of picture, then
its title) and can show the picture after all. They are not in Kids mode, where the picture in the frame is the guide.

## Left out, and why

- **Playing together at the same time, and accounts.** In Docker, devices share saved puzzles and take turns,
  but two people cannot move pieces on one table at once, and everybody shares one list.
- **Points, streaks, countdowns.** Calm and accomplishment are what puzzlers name, not competition. [INFERENCE]
