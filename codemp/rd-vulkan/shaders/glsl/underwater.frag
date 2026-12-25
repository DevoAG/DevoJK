#version 450
#extension GL_GOOGLE_include_directive : require

#include "global.h"

/*
DevoJK underwater view (vk_underwater in vk_motionblur.cpp): with the eye under water,
everything seen is seen through water. Each pixel keeps of its own light what survives
the way from it to the eye - red goes first, then green, blue lasts longest - and the
water's own colour, the light it scatters towards the eye, takes the place of the rest.
So near things keep their colours, far ones sink into the water's blue-green, and the
whole view leans to that colour. A very slight blur (the pixel and its four neighbours)
takes the edge off, as the eye's focus under water does.

push.strength.rgb - light lost per unit of water (see vk_underwater)
push.params.rgb   - the water's own colour, brightest channel 1
push.params.w     - how much of the scene's light the water's colour is lit by
*/

layout(set = 0, binding = 0) uniform sampler2D color_texture;
layout(set = 3, binding = 0) uniform sampler2D depth_texture;	// eye depth, 0 = sky

layout(location = 0) in vec2 frag_tex_coord;
layout(location = 0) out vec4 out_color;

layout(push_constant) uniform MotionBlurParams {
	vkMotionBlur_t push;
};

void main()
{
	ivec2 size = textureSize( color_texture, 0 );
	ivec2 X = ivec2( gl_FragCoord.xy );
	ivec2 lo = ivec2( 0 ), hi = size - 1;

	// the pixel, half, and its four neighbours, an eighth each
	vec4 centre = texelFetch( color_texture, X, 0 );
	vec3 c = centre.rgb * 0.5;
	c += texelFetch( color_texture, clamp( X + ivec2( 1, 0 ), lo, hi ), 0 ).rgb * 0.125;
	c += texelFetch( color_texture, clamp( X - ivec2( 1, 0 ), lo, hi ), 0 ).rgb * 0.125;
	c += texelFetch( color_texture, clamp( X + ivec2( 0, 1 ), lo, hi ), 0 ).rgb * 0.125;
	c += texelFetch( color_texture, clamp( X - ivec2( 0, 1 ), lo, hi ), 0 ).rgb * 0.125;

	// how far the light came (the sky, or nothing: as far as the water lets anything be seen)
	float d = texelFetch( depth_texture, X, 0 ).r;
	if ( d <= 0.0 )
		d = 4096.0;
	vec3 kept = exp( -push.strength.rgb * d );

	/*
	How brightly the water itself is lit: the scene's light, from 48 spots over the view.
	(Nine single pixels flickered: a lamp or a glint passing over one of them made the
	whole water brighten and darken. Now many, each counted at most as a lit wall - a lamp
	seen head-on doesn't light the water.)
	*/
	float lum = 0.0;
	for ( int y = 0; y < 6; y++ )
		for ( int x = 0; x < 8; x++ ) {
			vec2 uv = ( vec2( x, y ) + 0.5 ) / vec2( 8.0, 6.0 );
			vec3 s = textureLod( color_texture, uv, 0.0 ).rgb;
			lum += min( dot( s, vec3( 0.2126, 0.7152, 0.0722 ) ), 1.0 );
		}
	lum /= 48.0;
	vec3 body = push.params.rgb * lum * push.params.w;

	// (the whole view a little towards the water's colour, even close up)
	c *= mix( vec3( 1.0 ), push.params.rgb, 0.18 );
	out_color = vec4( c * kept + body * ( 1.0 - kept ), centre.a );
}
