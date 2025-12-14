import 'styled-components';
import type { Theme } from './styles/theme';

declare module 'styled-components' {
  // Extend the DefaultTheme used by styled-components with our app Theme
  // so properties like `fontSizes` are recognized on `theme`.
  export interface DefaultTheme extends Theme {}
}




