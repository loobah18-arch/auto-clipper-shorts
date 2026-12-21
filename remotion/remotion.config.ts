import { Config } from '@remotion/cli/config';

// ANGLE uses the real GPU on desktop; allow REMOTION_GL override (e.g. 'swangle' on headless CI).
const gl = (process.env.REMOTION_GL || 'angle') as 'angle' | 'swangle' | 'swiftshader' | 'egl' | 'angle-egl' | 'vulkan';
Config.setChromiumOpenGlRenderer(gl);
Config.setVideoImageFormat('jpeg');
Config.setJpegQuality(92);
Config.setConcurrency(2);
Config.setDelayRenderTimeoutInMilliseconds(120000);
