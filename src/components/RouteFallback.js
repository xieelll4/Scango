import React from 'react';
import LoadingScreen from './LoadingScreen';

export default function RouteFallback() {
  return <LoadingScreen message="Opening this screen..." />;
}
