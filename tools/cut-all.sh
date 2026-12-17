#!/bin/sh
# Re-cuts every sprite from the raw Flow downloads in art/flow/raw/ into assets/art/, then packs assets/art1.js to art8.js.
cd "$(dirname "$0")/.." || exit 1
R=art/flow/raw; A=assets/art; T=$(mktemp -d)
C() { python3 tools/cutout.py "$@" > /dev/null; }
C $R/s1/Pip_bat_character_poses_a8f181e1.jpg $A --min 20000 --keep-small 40 --rows 2 --names pip_up,pip_mid,pip_down,pip_ping,pip_scared,pip_happy
C $R/s2b/Character_sticker_sheet_of_animals_79adb357.jpg $A --min 8000 --keep-small 25 --rows 2 --names f_moley,f_ribbit,f_tiny,f_shelly,f_dusty
C $R/s3/Game_prop_sticker_sheet_layout_1abb385e.jpg $T/a --min 1500 --keep-small 12 --rows 3 --names=nest,-,-,stal,spider,drop
C $R/s3/Game_prop_sticker_sheet_layout_1abb385e.jpg $T/a --min 1500 --keep-small 12 --rows 3 --tol 95 --names=-,-,-,-,-,-,firefly
C $R/s3/Game_prop_sticker_sheet_layout_38740b3e.jpg $T/a --min 1500 --keep-small 12 --rows 3 --names=-,mush_on,mush_off
C $R/s4/Game_prop_doodle_stickers_grid_4140f842.jpg $T/a --min 1500 --keep-small 15 --rows 3 --names bridge_on,bridge_off,dirt,-,puddle,crumb
C $R/s4/Game_prop_doodle_stickers_grid_4140f842.jpg $T/a --min 1500 --keep-small 15 --rows 3 --no-defringe --names=-,-,-,web
C $R/s5/Cave_decoration_doodle_stickers___0aada243.jpg $T/a --min 3000 --keep-small 40 --rows 2 --names d_moss,d_mossdrip,d_stalagmite,d_crystal,d_shroom
C $R/s5/Cave_decoration_doodle_stickers___0aada243.jpg $T/b --min 3000 --keep-small 40 --rows 2 --fill-holes 60 --no-defringe --names=-,-,-,-,-,d_cobweb
magick $T/b/d_cobweb.png -flop $T/a/d_cobweb.png   # the corner goes top-left
U=$R/s6/Blank_game_UI_pieces_e50a11fc.jpg
C $U $T/a --min 1500 --keep-small 20 --rows 3 --names=btn,btn_cream,btn_round,panel,cell,cell_lock,bell_on,-,star_on
C $U $T/a --min 1500 --keep-small 20 --rows 3 --fill-holes 40 --names=-,-,-,-,-,-,-,bell_off,-,star_off
C $U $T/a --min 1500 --keep-small 60 --rows 3 --fill-holes 40 --names=-,-,-,-,-,-,-,-,-,-,icon_gear,icon_sound,icon_mute
cp $T/a/*.png $A/
rm -rf "$T"
python3 tools/pack-art.py | tail -1
