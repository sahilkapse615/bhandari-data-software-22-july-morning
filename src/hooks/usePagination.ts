import { useState, useMemo } from 'react';

export function usePagination<T>(items: T[], itemsPerPage: number = 10) {
  const [currentPage, setCurrentPage] = useState(1);
  
  const totalPages = Math.ceil(items.length / itemsPerPage);
  
  // Ensure current page is valid when items change (e.g., due to filtering)
  const validCurrentPage = Math.min(Math.max(1, currentPage), Math.max(1, totalPages));
  
  const currentData = useMemo(() => {
    const begin = (validCurrentPage - 1) * itemsPerPage;
    const end = begin + itemsPerPage;
    return items.slice(begin, end);
  }, [items, validCurrentPage, itemsPerPage]);
  
  return { 
    currentPage: validCurrentPage, 
    setCurrentPage, 
    totalPages, 
    currentData 
  };
}
