export const chromiumArgs = process.env.E2E_ANGLE
  ? [process.env.E2E_ANGLE]
  : process.platform === 'win32'
    ? ['--use-angle=d3d11']
    : ['--use-angle=swiftshader'];
