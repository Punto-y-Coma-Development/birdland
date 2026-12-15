# Per-photo overrides for tools/make_cutouts.py, picked by eye. Use with:
#   . tools/cutout_overrides.sh && python tools/make_cutouts.py <photos> img/birds
# Bird only: flying/hovering birds and birds in water (the water is not a perch).
export BIRD_ONLY=1188213,4257,4840,4956,5858,5919,6951
# Photographer watermarks next to the kept perch/ground (boxes are fractions of the photo).
export CLEAR="10340:0.8,0.85,1,1;10208:0.6,0.72,1,1;10834:0.9,0.87,1,1;17013:0.55,0.92,1,1;3017:0,0.9,1,1;339885:0,0.83,1,1;72957:0.9,0.87,1,1;201044:0,0.94,0.2,1"
