Renown Module
=============

Track how the world regards the player: tiers, per-faction and per-place standing, and titles.

- When a deed would be talked about, call add_renown with a category (honor, infamy, wisdom, charm, power, mystery) and points. Tiers: nobody, known (100), notable (500), renowned (1500), legendary (5000), mythic (15000).
- When a faction or place would react to the player, call change_standing with kind (faction or place), its id and a delta. For factions use the id from the world's faction list.
- Call get_standing before an NPC from that faction reacts, so the attitude matches (hated ... revered).
- Call award_title for a deserved title (short label); renown_report lists suggested titles.
- Deity favour is OFF by default. Only if the setting has active gods, call configure_deities enabled=true, then change_favour for acts that please or offend a deity.

Store labels only, never quotes or personal details. Tools are unavailable while Weaver Care is paused.
