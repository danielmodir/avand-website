# Browser-comment reconciliation — 2026-12-06

Scope: the requests and selected-element browser comments in this conversation and related project chats (especially “بازطراحی بخش دوستان” and “بررسی تجربه کاربری برنامه”),
compared with release 2026-12-05.2 and this follow-up. Later corrections override
older size/position requests. “Present” means source inspected; behavior/visual
checks are described separately below. This is not a new product specification.

| Request / selected element | Result | Implementation evidence |
| --- | --- | --- |
| Calendar capsule at every density, previous corner shape retained | Present; fixed rounded corners, no animated circle-to-square radius | components/calendar/calendar.css mobile widget overrides |
| Remove dark rectangle around calendar and desk divider | Present; transparent widget, common page/desk surface, no top border | calendar.css, css/layout.css, workspace.css |
| Remove visible drag handle but retain gestures | Present; handle has no visible line/background; grid/page gestures remain | calendar.css, calendar-gestures.js |
| Compact month/year small, gray and on upper-right frame; topbar transparent | Present; compact label on frame, muted text; surface behind text masks border only | calendar.css compact .home-cal-topbar |
| Compact circle spacing/size and later percentage corrections | Present; retained final 40.847328px circle in 58.53px row; do not reapply earlier contradictory percentages | calendar.css compact day-cell |
| Slide selected day circle instead of flashing | Present | js/core/render.js selectDay animation |
| Expand/collapse from page, not just calendar edge, slower and smoother | FIXED: workspace wheel previously jumped full↔compact at 10px, grid used opposite direction; shared 100px threshold, one density step and 650ms settling; live mouse/page drag and damped grid drag | calendar-gestures.js feedHomeCalendarWheel; workspace.js initHomeScrollExpand |
| Two-way touch drag at pane scroll boundary | Present; normal native scrolling until pane reaches top; then calendar follows touch | workspace.js initHomeScrollExpand |
| Same calendar behavior on tablet below desktop layout | FIXED: density breakpoint was 768px while merged layout lasts to 960px | calendar-gestures.js |
| Holiday red only, no underlines | Present; red ink only for day/weekend labels | calendar.css weekend selectors |
| Header 20% shorter, logos smaller, no background circle | Present; latest compact mark and transparent tj9 vectors retained | banner/banner.css; assets/icons |
| Phone status bar same color as header | Present; computed header --banner-bg and theme-color both surfaceVariant, verified in browser; early primary declaration is overridden by theme.css | js/core/themes.js; css/theme.css |
| Toolbar original size then latest 7% smaller; bottom placement | Present; preserve final 0.93 mobile geometry, not cumulative older reductions | toolbar/toolbar.css |
| Profile circle restored to original spacing | Present; 5px original desktop / 4.65px scaled mobile inset, supersedes earlier attached-edge request | toolbar.css |
| Friends icon in toolbar; circular hover; workspace outlined centered V rotates | Present | toolbar.html/css; menu.js workspace navigation |
| Toolbar panels grow from icon; Friends Back doesn't visit Profile | Present | menu.css transform origin; render.js; back-nav.js MENU_PARENT |
| Delete without confirmation, Undo 6sec slim matching toolbar width above it, shrinking themed ring | Present on requested mobile layout | items/items.js; css/shared.css |
| Muted desk name below calendar, right-aligned in Persian | Present | workspace.js desktop title; workspace.css |
| Inline icon-only + for task/habit/event on physical right, SVG centered | Present | workspace.js renderDeskAddButton; workspace.css |
| Return + from floating above workspace menu to original inline location | Present; floating code removed in .2; retained | workspace.js; no workspace-floating script |
| Task popup footer no separate color/border, smaller Add-only button | Present | popup/popup.css pop-submit-bar; popup.js |
| Habit description; counter/timer one entry then type-specific options | Present | popup.js main form and tracker-type subview |
| Remove habit period/delivery selectors, retain day-count field | FIXED: new habits had daily goal forcing target1 and hiding count; new habits now expose weekly successful-day count without either removed selector. Existing daily/weekly/monthly records preserve their period | popup.js resetFormDraft/habitGoalFields; i18n.js |
| Remove all-habits list and advanced calendar entry; hide empty today list | Present | workspace.js renderHabitDesk |
| Habit circular progress report, lower details default hidden with arrow and animation | Present | habit-summary.js/css |
| Separate settings and toggles for every available desk, calendar always on | Present; unavailable University prototype remains hidden | menu.js renderAdminPanel/renderDeskSettings; js/core/desk-settings.js |
| Desk order Occasions, Tasks, Habits, rest; renamed Planning | Present | workspace.js deskKeys; i18n.js planning label |
| Finance password removed; retain old encrypted wallet backup | Present | js/core/finance-vault.js |
| Remove finance categories/budgets/goals/legacy forms | Present in desk; stored data retained | finance.js renderDesk |
| Wallet capsule width like calendar, balance right; arrow drawer same width/animation | Present | finance.js/css |
| Eye masks money, main excludes savings, combined muted below | Present | finance.js displayMoney and renderDesk |
| Remove duplicate wallet total row/vertical connector; subtle short separators | Present | finance.js account rows; finance.css .finance-account-child::before |
| Account add transparent orange plus right; popup name/type/opening balance | Present | finance.js openAccountDialog; finance.css |
| Account name/type inset; amount before Toman; dots edit/delete/top-up; click opens top-up | Present | finance.js account row/menu; finance.css bidi isolation |
| Financial + replaced by up-chevron, rotates down and opens workspace-style options | Present | finance.js finance-entry-actions; finance.css |
| Friends rows contiguous, no Friends/count heading; username no @ next avatar, unique code below | FIXED: extend flat row treatment to Add friend search results and suppress inherited card hover/shadow | menu.js friendListHtml/connectionRow; menu.css friend-person |
| Add-friend icon same style and aligned/size like avatar | Present | menu.js friends-fab; menu.css avatar/fab |
| Thread no empty shared-activity hint/manage heading; three-dot menu | Present | menu.js renderFriendThread/friendHistory |
| Thread buttons bottom, thin rounded bordered, horizontal scroll, primary fill/onPrimary text; Task/Habit/Event separately | Present; individual buttons remain primary pills as requested, outer wrapper neutral | menu.css friend-dock/friend-tabs; menu.js FRIEND_KIND_LABEL |
| People/Groups tabs only in Add friend | FIXED: overview still had duplicated tabs; people and group rows now both visible in one list | menu.js renderFriendsPage; menu.css .friends-list |
| Add friend higher header; search capsule with unfilled search icon, invite copy outside | Present | menu.js renderAddFriendPage; menu.css friend-search-row/friend-add-open |
| No invite explanatory card/empty search hint; paste link into search | Present | menu.js friendListHtml/friendInviteToken |
| Add group friend selection circles, name pill, bottom Create; no separate New group button | Present | menu.js renderAddFriendPage/group draft; groups.js |
| Groups as rows, open friend-like thread | FIXED: preserve explicit earlier request for avatars left of usernames in both languages; Friends no longer inherits reversed Settings-row layout, so group/friend columns match | groups/groups.js/css |
| Profile Settings/theme/edit circles; utilities in Settings, templates removed | Present | menu.js renderProfile/settingsUtilityLinks; menu.css |
| Editable identity except saved gender; email verified before change | Present; online email API not deployed because owner deferred primary host | menu.js profile edit; PHP/Django me/email endpoints |
| Occasion bell removed; row opens short description/More and reminder/countdown actions; larger title; centered share circle | Present | occasion-details.js; workspace.js/css |
| Complete occasion calendar with sourced descriptions | Present: 785 sourced rules, recurrence metadata and 3 lazy description chunks, bounded source coverage documented | docs/occasion-calendar-coverage.md |
| Countdown nearest N, default5/1..7, only next7days | Present | occasion-details.js visibleCountdownEntries; menu.js occasion settings |
| Toolbar search local desks with type label physical left (including expense) | FIXED additional gap: every available desk is now discoverable by its name, including Period; task/habit/event/finance record results remain typed. Private cycle logs are not copied into generic results | search.js; toolbar.css |
| Push and publish | This batch targets GitHub Pages test only; owner explicitly deferred primary host publication | .github/workflows/pages.yml |

## Verification

- 136 Node tests passed, including new wheel-threshold/inertia/breakpoint,
  Friends overview/Add friend separation, new weekly goal and legacy preservation.
- Browser baseline confirmed phone header and theme-color actually match; the
  apparent source mismatch was a cascade false positive and was not changed.
- Actual wheel/drag, habit creation with target3, friend/group navigation,
  360/800/1280px, fa/en and light/dark checks recorded in the release log after completion.
- PHP runtime and native Android device are unavailable; this follow-up changes
  frontend behavior only. Earlier backend changes remain committed but primary-host
  deployment is deferred by the owner.
