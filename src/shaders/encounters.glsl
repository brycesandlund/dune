// Three vectors per approach, shared by terrain, sky and boot patches.
uniform vec4 approaches[WORM_VECTORS];
uniform highp int wormCount;
vec4 maw;
vec4 course;
vec4 eruption;
int wormSlot=0;
void loadWorm(int i){
  wormSlot=i;
  maw=approaches[3*i];
  course=approaches[3*i+1];
  eruption=approaches[3*i+2];
}
